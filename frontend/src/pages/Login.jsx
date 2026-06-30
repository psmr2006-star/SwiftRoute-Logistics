import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const { dark, toggle } = useTheme()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const user = await login(email, password)
      if (user.role === 'CUSTOMER') navigate('/customer/orders')
      else if (user.role === 'AGENT') navigate('/agent/orders')
      else navigate('/admin/dashboard')
    } catch {
      setError('Invalid email or password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-cream flex">
      <button onClick={toggle} className="fixed top-4 right-4 z-50 w-9 h-9 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-card flex items-center justify-center text-ink-secondary hover:text-ink transition-colors">
        {dark
          ? <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" /></svg>
          : <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" /></svg>
        }
      </button>
      {/* Left panel */}
      <div className="hidden lg:flex w-1/2 bg-gradient-to-br from-brand-teal to-brand-tealDark flex-col justify-between p-12">
        <span className="font-display text-3xl text-white">SwiftRoute</span>
        <div>
          <h2 className="font-display text-5xl text-white leading-tight mb-4">Deliver with<br />confidence.</h2>
          <p className="text-brand-tealLight text-lg">Real-time last-mile delivery tracking for the modern world.</p>
        </div>
        <div className="flex gap-6 text-white/70 text-sm font-medium">
          <span>Live Tracking</span>
          <span>Route Optimization</span>
          <span>Analytics</span>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="mb-8">
            <h1 className="font-display text-3xl text-ink mb-2">Welcome back</h1>
            <p className="text-ink-secondary text-sm">Sign in to your account to continue</p>
          </div>

          {error && (
            <div className="mb-5 px-4 py-3 bg-pastel-rose border border-red-200 rounded-xl text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-1.5">Username</label>
              <input type="text" value={email} onChange={e => setEmail(e.target.value)} required className="input-field" placeholder="admin, user1, agent1..." autoComplete="username" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-1.5">Password</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required className="input-field" placeholder="••••••••" />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full justify-center flex items-center gap-2 mt-2">
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-ink-secondary">
            No account?{' '}
            <Link to="/register" className="text-brand-teal font-semibold hover:text-brand-tealDark">Create one</Link>
          </p>

          <div className="mt-8 pt-6 border-t border-[var(--color-border)]">
            <p className="text-xs text-ink-muted text-center font-medium mb-3">Demo credentials</p>
            <div className="bg-[var(--chip-teal-bg)] rounded-xl p-3 text-xs space-y-1.5" style={{ color: 'var(--chip-teal-text)' }}>
              <p><span className="font-bold">admin</span> / 1234 &nbsp;·&nbsp; <span className="font-bold">agent1</span> / 1234</p>
              <p><span className="font-bold">user1</span> / 1234 &nbsp;·&nbsp; user2 ... user150 / 1234</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
