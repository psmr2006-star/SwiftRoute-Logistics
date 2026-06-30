import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../../lib/api'
import OrderCard from '../../components/OrderCard'
import Layout from '../../components/Layout'
import { IconPackage, IconPlus } from '../../components/Icons'

const CANCELLABLE = ['PENDING', 'ASSIGNED']

export default function OrderHistory() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Fetch each order with full details (including deliveryOtp)
    api.get('/orders/mine').then(async ({ data }) => {
      const basic = data.data
      // For active orders, fetch full detail to get OTP + agent location
      const enriched = await Promise.all(
        basic.map(async order => {
          if (['ASSIGNED','PICKED_UP','IN_TRANSIT'].includes(order.status)) {
            try {
              const { data: detail } = await api.get(`/orders/${order.id}`)
              return detail.data
            } catch { return order }
          }
          return order
        })
      )
      setOrders(enriched)
      setLoading(false)
    })
  }, [])

  const activeOrders   = orders.filter(o => !['DELIVERED','CANCELLED'].includes(o.status))
  const finishedOrders = orders.filter(o => ['DELIVERED','CANCELLED'].includes(o.status))

  async function cancelOrder(orderId) {
    if (!window.confirm('Cancel this order?')) return
    try {
      await api.delete(`/orders/${orderId}`)
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'CANCELLED' } : o))
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to cancel order')
    }
  }

  return (
    <Layout>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-3xl text-ink">My Orders</h1>
          <p className="text-ink-secondary text-sm mt-1">{orders.length} order{orders.length !== 1 ? 's' : ''} total</p>
        </div>
        <button onClick={() => navigate('/customer/place-order')} className="btn-primary flex items-center gap-2">
          <IconPlus className="w-4 h-4" />
          New Order
        </button>
      </div>

      {loading && (
        <div className="flex items-center justify-center h-40">
          <div className="w-5 h-5 border-2 border-brand-teal border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && orders.length === 0 && (
        <div className="bg-[var(--color-surface)] rounded-2xl shadow-card text-center py-16 px-8">
          <div className="w-16 h-16 rounded-2xl bg-[var(--chip-teal-bg)] flex items-center justify-center mx-auto mb-4">
            <IconPackage className="w-8 h-8" style={{ color: 'var(--chip-teal-text)' }} />
          </div>
          <h3 className="font-display text-xl text-ink mb-2">No orders yet</h3>
          <p className="text-ink-secondary text-sm mb-6">Place your first delivery order to get started</p>
          <button onClick={() => navigate('/customer/place-order')} className="btn-primary">
            Place your first order
          </button>
        </div>
      )}

      {/* Active orders */}
      {activeOrders.length > 0 && (
        <div className="mb-8">
          <h2 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-3">
            Active — {activeOrders.length}
          </h2>
          <div className="grid grid-cols-2 gap-4">
            {activeOrders.map(order => (
              <OrderCard
                key={order.id}
                order={order}
                to={order.status !== 'PENDING' ? `/customer/orders/${order.id}/track` : undefined}
                actions={
                  <div className="flex flex-col gap-2">
                    {order.status !== 'PENDING' && (
                      <div className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-sm font-semibold"
                        style={{ background: 'var(--color-teal)', color: 'white' }}>
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                        Track Live Location
                      </div>
                    )}
                    {order.status === 'PENDING' && (
                      <p className="text-center text-xs text-ink-muted py-1">
                        Waiting for agent assignment...
                      </p>
                    )}
                    {CANCELLABLE.includes(order.status) && (
                      <button
                        onClick={e => { e.preventDefault(); e.stopPropagation(); cancelOrder(order.id) }}
                        className="w-full py-2 rounded-xl text-xs font-semibold transition-colors"
                        style={{ background: 'var(--badge-cancelled-bg)', color: 'var(--badge-cancelled-text)' }}
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                }
              />
            ))}
          </div>
        </div>
      )}

      {/* Past orders */}
      {finishedOrders.length > 0 && (
        <div>
          <h2 className="text-xs font-semibold text-ink-secondary uppercase tracking-widest mb-3">
            History — {finishedOrders.length}
          </h2>
          <div className="grid grid-cols-2 gap-4">
            {finishedOrders.map(order => (
              <OrderCard key={order.id} order={order} to={`/customer/orders/${order.id}`} />
            ))}
          </div>
        </div>
      )}
    </Layout>
  )
}
