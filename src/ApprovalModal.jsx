import { formatEther } from 'viem'

const COPY = {
  transaction: {
    header: 'Turnkey Wallet Transaction Request',
    subtitle:
      'Review the transaction below. Approving will submit it onchain via your Turnkey embedded wallet.',
    Body: TransactionBody,
  },
  typedData: {
    header: 'Turnkey Wallet Signature Request',
    subtitle:
      'Review the EIP-712 typed data below. Your Turnkey embedded wallet will produce this signature.',
    Body: TypedDataBody,
  },
  message: {
    header: 'Turnkey Wallet Signature Request',
    subtitle:
      'Review the message below. Your Turnkey embedded wallet will produce this signature.',
    Body: MessageBody,
  },
}

export function ApprovalModal({ request, onApprove, onReject }) {
  const { header, subtitle, Body } = COPY[request.kind]
  return (
    <div className="sig-modal-overlay" role="dialog" aria-modal="true">
      <div className="sig-modal">
        <h2>{header}</h2>
        <p className="sig-modal-subtitle">{subtitle}</p>

        <Body {...request} />

        <div className="sig-modal-actions">
          <button className="sig-deny" onClick={onReject}>Reject</button>
          <button className="sig-approve" onClick={onApprove}>Approve</button>
        </div>
      </div>
    </div>
  )
}

function Field({ label, value }) {
  return (
    <div className="sig-field-row">
      <span className="sig-label">{label}</span>
      <span className="sig-value">{value}</span>
    </div>
  )
}

function Json({ title, value }) {
  return (
    <section>
      <h3>{title}</h3>
      <pre>{typeof value === 'string' ? value : JSON.stringify(value, null, 2)}</pre>
    </section>
  )
}

function MessageBody({ message }) {
  return <Json title="Message" value={message} />
}

function TypedDataBody({ typedData }) {
  return (
    <>
      <Json title="Domain" value={typedData.domain} />
      <Json title="Primary type" value={typedData.primaryType} />
      <Json title="Message" value={typedData.message} />
    </>
  )
}

function TransactionBody({ tx, chain, erc20Transfer }) {
  const network = `${chain.name} (${chain.id})`

  if (erc20Transfer) {
    const { amount, symbol, recipient, tokenAddress } = erc20Transfer
    return (
      <section>
        <h3>Token transfer</h3>
        <div className="sig-field-group">
          <Field label="Amount" value={symbol ? `${amount} ${symbol}` : `${amount} (raw)`} />
          <Field label="Recipient" value={recipient} />
          <Field label="Token" value={tokenAddress} />
          <Field label="Network" value={network} />
        </div>
      </section>
    )
  }

  return (
    <section>
      <h3>Transaction</h3>
      <div className="sig-field-group">
        <Field label="To" value={tx.to} />
        <Field
          label="Value"
          value={`${formatEther(BigInt(tx.value ?? 0))} ${chain.nativeCurrency.symbol}`}
        />
        <Field label="Network" value={network} />
        {tx.data && tx.data !== '0x' && (
          <Field
            label="Data"
            value={`${tx.data.slice(0, 10)}… (${(tx.data.length - 2) / 2} bytes)`}
          />
        )}
      </div>
    </section>
  )
}
