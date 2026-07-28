import { useCallback, useEffect, useRef, useState } from 'react'
import { useTurnkey, AuthState, ClientState, WalletSource } from '@turnkey/react-wallet-kit'
import { createAccount } from '@turnkey/viem'
import {
  createWalletClient,
  createPublicClient,
  http,
  extractChain,
  decodeFunctionData,
  erc20Abi,
  formatUnits,
} from 'viem'
import * as chains from 'viem/chains'

export const DEFAULT_WALLET_NAME = 'Default Wallet'

export const DEFAULT_ETH_ACCOUNT = {
  curve: 'CURVE_SECP256K1',
  pathFormat: 'PATH_FORMAT_BIP32',
  path: "m/44'/60'/0'/0/0",
  addressFormat: 'ADDRESS_FORMAT_ETHEREUM',
}

/**
 * Turnkey auth reduced to what Halliday needs: a viem account to sign with,
 * its address, and connect/disconnect.
 */
export function useTurnkeyAccount() {
  const {
    clientState,
    authState,
    handleLogin,
    logout,
    wallets,
    httpClient,
    session,
    createWallet,
    refreshWallets,
  } = useTurnkey()
  const [signer, setSigner] = useState(null)
  const provisioning = useRef(false)

  const isLoading = clientState !== ClientState.Ready
  const isConnected = authState === AuthState.Authenticated
  const wallet = wallets.find((w) => w.source === WalletSource.Embedded)
  const address = wallet?.accounts[0]?.address

  // Sign-up methods without a `customWallet` (wallet auth, OAuth) land the user
  // in a sub-organization with no embedded wallet, so create one on demand.
  useEffect(() => {
    if (!isConnected || wallet || provisioning.current) return
    provisioning.current = true
    ;(async () => {
      try {
        const fresh = await refreshWallets()
        if (fresh.some((w) => w.source === WalletSource.Embedded)) return
        await createWallet({
          walletName: DEFAULT_WALLET_NAME,
          accounts: [DEFAULT_ETH_ACCOUNT],
        })
        await refreshWallets()
      } catch (error) {
        console.error('Failed to provision embedded wallet:', error)
      } finally {
        provisioning.current = false
      }
    })()
  }, [isConnected, wallet, createWallet, refreshWallets])

  // `createAccount` wraps the Turnkey signing API as a viem LocalAccount, which
  // is all `turnkeyWallet` needs to sign messages and transactions. It is
  // tagged with its address so a stale account is never handed to Halliday.
  useEffect(() => {
    if (!address || !session || !httpClient) return
    createAccount({ client: httpClient, organizationId: session.organizationId, signWith: address })
      .then((account) => setSigner({ address, account }))
      .catch((error) => console.error('Failed to create signing account:', error))
  }, [address, session, httpClient])

  return {
    address,
    account: signer && signer.address === address ? signer.account : null,
    isConnected,
    isLoading,
    connect: () => (isConnected ? logout() : handleLogin()),
  }
}

/**
 * Gates Halliday's signing requests behind a review modal. `requestApproval`
 * returns a promise that resolves when the user approves and rejects when they
 * don't — exactly the contract the wallet role functions await on.
 */
export function useApproval() {
  const [request, setRequest] = useState(null)

  const requestApproval = useCallback(
    (details) => new Promise((resolve, reject) => setRequest({ ...details, resolve, reject })),
    [],
  )

  const approve = () => {
    request.resolve()
    setRequest(null)
  }

  const reject = () => {
    request.reject(new Error('User rejected request'))
    setRequest(null)
  }

  return { request, requestApproval, approve, reject }
}

const resolveChain = ({ chain_id, network, native_currency, rpc }) => {
  const id = Number(chain_id)
  if (rpc) {
    return { id, name: network, nativeCurrency: native_currency, rpcUrls: { default: { http: [rpc] } } }
  }
  const chain = extractChain({ chains: Object.values(chains), id })
  if (!chain) throw new Error(`Unsupported chainId: ${id}`)
  return chain
}

// Describes a transaction as an ERC20 transfer so the approval modal can show
// an amount and a token instead of raw calldata. Null when it isn't one.
const describeErc20Transfer = async (tx, publicClient) => {
  if (!tx.data || tx.data === '0x') return null
  let decoded
  try {
    decoded = decodeFunctionData({ abi: erc20Abi, data: tx.data })
  } catch {
    return null
  }
  if (decoded.functionName !== 'transfer') return null

  const [recipient, rawAmount] = decoded.args
  try {
    const [symbol, decimals] = await Promise.all([
      publicClient.readContract({ address: tx.to, abi: erc20Abi, functionName: 'symbol' }),
      publicClient.readContract({ address: tx.to, abi: erc20Abi, functionName: 'decimals' }),
    ])
    return { tokenAddress: tx.to, symbol, decimals, recipient, amount: formatUnits(rawAmount, decimals) }
  } catch {
    return { tokenAddress: tx.to, recipient, amount: rawAmount.toString() }
  }
}

/**
 * Adapts a Turnkey viem account to Halliday's wallet role — usable as an
 * `owner`, a deposit `funder`, or a withdrawal `funder`. Every request is
 * gated on `requestApproval`, which resolves once the user accepts.
 */
export const turnkeyWallet = (account, requestApproval) => ({
  walletName: 'Turnkey Wallet',

  getAddress: async () => account.address,

  signMessage: async ({ message }) => {
    await requestApproval({ kind: 'message', message })
    return account.signMessage({ message })
  },

  signTypedData: async ({ typedData }) => {
    const parsed = JSON.parse(typedData)
    await requestApproval({ kind: 'typedData', typedData: parsed })
    return account.signTypedData(parsed)
  },

  sendTransaction: async (tx, chainConfig) => {
    const chain = resolveChain(chainConfig)
    const transport = http(chainConfig.rpc)
    const publicClient = createPublicClient({ chain, transport })

    await requestApproval({
      kind: 'transaction',
      tx,
      chain,
      erc20Transfer: await describeErc20Transfer(tx, publicClient),
    })

    const hash = await createWalletClient({ account, chain, transport }).sendTransaction({
      to: tx.to,
      value: tx.value,
      data: tx.data,
      gas: tx.gasLimit,
      nonce: tx.nonce,
    })
    const receipt = await publicClient.waitForTransactionReceipt({ hash })
    return { ...receipt, blockNumber: Number(receipt.blockNumber), rawReceipt: receipt }
  },
})
