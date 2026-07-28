import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Buffer } from 'buffer'
import { TurnkeyProvider } from '@turnkey/react-wallet-kit'
import { HallidayPaymentsProvider } from '@halliday-sdk/payments/react'
import '@turnkey/react-wallet-kit/styles.css'
import App from './App.jsx'
import { DEFAULT_WALLET_NAME, DEFAULT_ETH_ACCOUNT } from './turnkey.js'

// Turnkey's crypto helpers expect a global Buffer.
window.Buffer = Buffer

const TURNKEY_ORGANIZATION_ID = import.meta.env.VITE_TURNKEY_ORGANIZATION_ID
const TURNKEY_AUTH_PROXY_CONFIG_ID = import.meta.env.VITE_TURNKEY_AUTH_PROXY_CONFIG_ID
const HALLIDAY_API_KEY = import.meta.env.VITE_HALLIDAY_API_KEY

// ETH and USDC on Base — the assets the user can deposit into and withdraw from.
const ASSETS = ['base:0x', 'base:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913']

const missing = [
  ['VITE_TURNKEY_ORGANIZATION_ID', TURNKEY_ORGANIZATION_ID],
  ['VITE_TURNKEY_AUTH_PROXY_CONFIG_ID', TURNKEY_AUTH_PROXY_CONFIG_ID],
  ['VITE_HALLIDAY_API_KEY', HALLIDAY_API_KEY],
].filter(([, value]) => !value || value.startsWith('_'))

if (missing.length) {
  alert(`Error: set ${missing.map(([name]) => name).join(', ')} in .env`)
}

// Attached to each sign-up method so a new user always lands with an EVM account.
const customWallet = {
  walletName: DEFAULT_WALLET_NAME,
  walletAccounts: [DEFAULT_ETH_ACCOUNT],
}

const turnkeyConfig = {
  organizationId: TURNKEY_ORGANIZATION_ID,
  authProxyConfigId: TURNKEY_AUTH_PROXY_CONFIG_ID,
  auth: {
    createSuborgParams: {
      passkeyAuth: { userName: 'Passkey User', customWallet },
      emailOtpAuth: { userName: 'Email User', customWallet },
    },
  },
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TurnkeyProvider
      config={turnkeyConfig}
      callbacks={{ onError: (error) => console.error('Turnkey error:', error) }}
    >
      <HallidayPaymentsProvider apiKey={HALLIDAY_API_KEY} deposit={{ outputs: ASSETS }}>
        <App />
      </HallidayPaymentsProvider>
    </TurnkeyProvider>
  </StrictMode>,
)
