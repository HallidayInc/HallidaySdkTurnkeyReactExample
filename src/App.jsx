import { useEffect } from 'react'
import { useHallidayPayments } from '@halliday-sdk/payments/react'
import { useTurnkeyAccount, useApproval, turnkeyWallet } from './turnkey.js'
import { ApprovalModal } from './ApprovalModal.jsx'
import './App.css'

function HallidayEventLogger() {
  const { instance } = useHallidayPayments()

  useEffect(() => {
    const offStatus = instance.on('status', (s) => console.log(`status: ${s.type}`))
    const offError = instance.on('error', (e) => console.log(`error (${e.source}): ${e.message}`))
    const offClose = instance.on('close', () => console.log('widget closed'))

    return () => {
      offStatus()
      offError()
      offClose()
    }
  }, [instance])

  return null
}

export default function App() {
  const { address, account, isConnected, isLoading, connect } = useTurnkeyAccount()
  const { openDeposit, openWithdrawal, openActivity, updateWallets, isReady } =
    useHallidayPayments()
  const { request, requestApproval, approve, reject } = useApproval()

  const enabled = isConnected && !!account && isReady

  useEffect(() => {
    if (!enabled) return
    const wallet = turnkeyWallet(account, requestApproval)

    updateWallets({
      owner: wallet,
      deposit: { funders: [wallet], destinationAddress: address },
      withdrawal: { funder: wallet },
    })
  }, [enabled, account, address, requestApproval, updateWallets])

  return (
    <div className="halliday-container">
      <HallidayEventLogger />
      <h1>Halliday SDK Turnkey Example</h1>
      <button disabled={isLoading} onClick={connect}>
        {isConnected ? 'Disconnect' : 'Connect'}
      </button>
      <button disabled={!enabled} onClick={openDeposit}>
        Deposit with Halliday
      </button>
      <button disabled={!enabled} onClick={openWithdrawal}>
        Withdraw
      </button>
      <button disabled={!enabled} onClick={openActivity}>
        Activity
      </button>
      {address && <p>Wallet: {address}</p>}

      {request && (
        <ApprovalModal request={request} onApprove={approve} onReject={reject} />
      )}
    </div>
  )
}
