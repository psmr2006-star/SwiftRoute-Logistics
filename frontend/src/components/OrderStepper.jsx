import { IconClipboard, IconUser, IconBox, IconTruck, IconCheckCircle } from './Icons'

const STEPS = [
  { key: 'PENDING',    label: 'Order Placed',   Icon: IconClipboard,   tsField: 'createdAt'   },
  { key: 'ASSIGNED',   label: 'Agent Assigned',  Icon: IconUser,        tsField: 'assignedAt'  },
  { key: 'PICKED_UP',  label: 'Picked Up',       Icon: IconBox,         tsField: 'pickedUpAt'  },
  { key: 'IN_TRANSIT', label: 'In Transit',       Icon: IconTruck,       tsField: 'inTransitAt' },
  { key: 'DELIVERED',  label: 'Delivered',        Icon: IconCheckCircle, tsField: 'deliveredAt' },
]
const STATUS_ORDER = ['PENDING','ASSIGNED','PICKED_UP','IN_TRANSIT','DELIVERED']

function fmt(ts) {
  if (!ts) return null
  return new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function OrderStepper({ order }) {
  const isCancelled = order.status === 'CANCELLED'
  const currentIdx  = isCancelled ? -1 : STATUS_ORDER.indexOf(order.status)

  return (
    <div className="bg-[var(--color-surface)] rounded-2xl shadow-card px-6 py-5">
      <div className="flex items-start">
        {STEPS.map((step, i) => {
          const ts      = order[step.tsField]
          const done    = !isCancelled && currentIdx >= i
          const active  = !isCancelled && currentIdx === i
          const last    = i === STEPS.length - 1

          return (
            <div key={step.key} className="flex items-start flex-1">
              <div className="flex flex-col items-center flex-1">
                {/* Circle */}
                <div className="relative flex items-center justify-center mb-2">
                  {active && (
                    <div className="absolute rounded-full animate-ping"
                      style={{ inset: -6, background: 'rgba(91,159,143,0.2)' }} />
                  )}
                  <div className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all duration-500 ${
                    done ? 'bg-brand-teal' : 'bg-[var(--color-border)]'
                  }`}
                  style={active ? { boxShadow: '0 0 0 4px rgba(91,159,143,0.2)' } : {}}>
                    <step.Icon className="w-4 h-4" style={{ color: done ? 'white' : 'var(--color-ink-muted)' }} />
                  </div>
                </div>

                {/* Label */}
                <p className={`text-xs font-semibold text-center leading-tight ${done ? 'text-ink' : 'text-ink-muted'}`}>
                  {step.label}
                </p>

                {/* Timestamp */}
                <p className={`text-xs text-center mt-1 tabular-nums ${done ? 'text-ink-secondary' : 'text-ink-muted opacity-40'}`}>
                  {ts ? fmt(ts) : '—'}
                </p>
              </div>

              {/* Connector */}
              {!last && (
                <div className="flex-1 h-0.5 mt-4 mx-1 rounded-full overflow-hidden"
                  style={{ background: 'var(--color-border)' }}>
                  <div className="h-full rounded-full transition-all duration-700"
                    style={{
                      background: 'linear-gradient(90deg, #5B9E8F, #7DD4C4)',
                      width: done ? '100%' : active ? '50%' : '0%',
                    }} />
                </div>
              )}
            </div>
          )
        })}

        {/* Cancelled appended after last step */}
        {isCancelled && (
          <>
            <div className="flex-1 h-0.5 mt-4 mx-1 rounded-full"
              style={{ background: 'var(--badge-cancelled-bg)' }} />
            <div className="flex flex-col items-center flex-1">
              <div className="w-9 h-9 rounded-full flex items-center justify-center mb-2"
                style={{ background: 'var(--badge-cancelled-bg)' }}>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                  style={{ color: 'var(--badge-cancelled-text)' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <p className="text-xs font-semibold text-center" style={{ color: 'var(--badge-cancelled-text)' }}>
                Cancelled
              </p>
              {order.cancelledAt && (
                <p className="text-xs text-center mt-1 tabular-nums text-ink-secondary">
                  {fmt(order.cancelledAt)}
                </p>
              )}
              {order.cancelReason && (
                <p className="text-xs text-center mt-0.5 text-ink-muted">{order.cancelReason}</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
