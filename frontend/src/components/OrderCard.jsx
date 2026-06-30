import { Link } from 'react-router-dom'

const STATUS_MAP = {
  PENDING:    { bg: 'var(--badge-pending-bg)',   text: 'var(--badge-pending-text)',   dot: '#FBBF24', label: 'Pending' },
  ASSIGNED:   { bg: 'var(--badge-assigned-bg)',  text: 'var(--badge-assigned-text)',  dot: '#60A5FA', label: 'Assigned' },
  PICKED_UP:  { bg: 'var(--badge-pickup-bg)',    text: 'var(--badge-pickup-text)',    dot: '#C084FC', label: 'Picked Up' },
  IN_TRANSIT: { bg: 'var(--badge-transit-bg)',   text: 'var(--badge-transit-text)',   dot: '#5BBFAD', label: 'In Transit' },
  DELIVERED:  { bg: 'var(--badge-delivered-bg)', text: 'var(--badge-delivered-text)', dot: '#34D399', label: 'Delivered' },
  CANCELLED:  { bg: 'var(--badge-cancelled-bg)', text: 'var(--badge-cancelled-text)', dot: '#F87171', label: 'Cancelled' },
}

// Inner card content — shared between clickable and non-clickable variants
function CardContent({ order, actions }) {
  const cfg      = STATUS_MAP[order.status] || STATUS_MAP.PENDING
  const isActive = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'].includes(order.status)

  return (
    <>
      {/* Accent line at top for active orders */}
      {isActive && (
        <div className="h-0.5 w-full" style={{ background: `linear-gradient(90deg, ${cfg.dot}, transparent)` }} />
      )}

      <div className="p-5 flex flex-col gap-3 flex-1">
        {/* ID + Status */}
        <div className="flex items-center justify-between">
          <span className="text-xs text-ink-muted font-mono">#{order.id.slice(0, 8)}</span>
          <span style={{ background: cfg.bg, color: cfg.text }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold">
            <span style={{
              background: cfg.dot,
              boxShadow: isActive ? `0 0 4px ${cfg.dot}` : 'none',
              animation: isActive ? 'agentPulse 2s ease-out infinite' : 'none',
            }} className="w-1.5 h-1.5 rounded-full" />
            {cfg.label}
          </span>
        </div>

        {/* Addresses */}
        <div>
          <p className="text-sm font-semibold text-ink leading-snug">{order.pickupAddress}</p>
          <p className="text-xs text-ink-secondary mt-1 flex items-center gap-1">
            <span className="text-ink-muted">↓</span>
            {order.dropAddress}
          </p>
        </div>

        {/* Date */}
        <p className="text-xs text-ink-muted">
          {new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
        </p>

        {/* Agent info — only when assigned */}
        {isActive && order.agent?.name && (
          <div className="flex items-center gap-2.5 pt-2 border-t border-[var(--color-border)]">
            <div className="w-6 h-6 rounded-full bg-[var(--chip-teal-bg)] flex items-center justify-center text-xs font-bold shrink-0"
              style={{ color: 'var(--chip-teal-text)' }}>
              {order.agent.name[0]}
            </div>
            <div>
              <p className="text-xs font-semibold text-ink">{order.agent.name}</p>
              {order.agent.phone && <p className="text-xs text-ink-muted">{order.agent.phone}</p>}
            </div>
          </div>
        )}

        {/* OTP — teal style, only when agent assigned */}
        {isActive && order.deliveryOtp && (
          <div className="rounded-xl px-3 py-2.5 flex items-center justify-between"
            style={{ background: 'rgba(91,159,143,0.1)', border: '1px solid rgba(91,159,143,0.2)' }}>
            <div>
              <p className="text-xs font-medium text-ink-secondary mb-0.5">Delivery OTP</p>
              <p className="font-display text-xl tracking-[0.3em] font-bold" style={{ color: 'var(--color-teal)' }}>
                {order.deliveryOtp}
              </p>
            </div>
            <p className="text-xs text-ink-muted text-right">Share with<br />your agent</p>
          </div>
        )}
      </div>

      {/* Actions slot */}
      {actions && (
        <div className="px-4 pb-4">
          {actions}
        </div>
      )}
    </>
  )
}

// Main export — wraps in Link if `to` is provided, otherwise plain div
export default function OrderCard({ order, actions, to }) {
  const base = "bg-[var(--color-surface)] rounded-2xl shadow-card transition-all duration-200 flex flex-col overflow-hidden"
  const hover = "hover:shadow-card-hover hover:-translate-y-0.5 cursor-pointer"

  if (to) {
    return (
      <Link to={to} className={`${base} ${hover}`} style={{ textDecoration: 'none' }}>
        <CardContent order={order} actions={actions} />
      </Link>
    )
  }

  return (
    <div className={`${base} hover:shadow-card-hover`}>
      <CardContent order={order} actions={actions} />
    </div>
  )
}
