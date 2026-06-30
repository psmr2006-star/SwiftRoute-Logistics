import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const { dark, toggle } = useTheme()
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', role: 'CUSTOMER' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const set = field => e => setForm(f => ({ ...f, [field]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const user = await register(form)
      if (user.role === 'CUSTOMER') navigate('/customer/orders')
      else navigate('/agent/orders')
    } catch {
      setError('Registration failed. Username may already be taken.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-cream flex items-center justify-center p-8">
      <button onClick={toggle} className="fixed top-4 right-4 z-50 w-9 h-9 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-card flex items-center justify-center text-ink-secondary hover:text-ink transition-colors">
        {dark
          ? <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" /></svg>
          : <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" /></svg>
        }
      </button>
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <span className="font-display text-3xl text-ink">Swift<span className="text-brand-teal">Route</span></span>
          <h1 className="font-display text-2xl text-ink mt-4 mb-1">Create your account</h1>
          <p className="text-ink-secondary text-sm">Get started in seconds</p>
        </div>

        <div className="card">
          {error && (
            <div className="mb-5 px-4 py-3 bg-pastel-rose border border-red-200 rounded-xl text-sm text-red-700">{error}</div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-1.5">Full Name</label>
                <input placeholder="Nikhil Reddy" value={form.name} onChange={set('name')} required className="input-field" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-1.5">Username</label>
                <input type="text" placeholder="e.g. john123" value={form.email} onChange={set('email')} required className="input-field" autoComplete="username" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-1.5">Password</label>
                <input type="password" placeholder="••••••••" value={form.password} onChange={set('password')} required className="input-field" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-1.5">Phone</label>
                <input placeholder="+91 00000 00000" value={form.phone} onChange={set('phone')} className="input-field" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-secondary uppercase tracking-wide mb-2">I am a</label>
              <div className="grid grid-cols-2 gap-3">
                {['CUSTOMER', 'AGENT'].map(role => (
                  <button key={role} type="button" onClick={() => setForm(f => ({ ...f, role }))}
                    className={`py-3 rounded-xl border text-sm font-semibold transition-all duration-150 ${
                      form.role === role
                        ? 'bg-brand-teal text-white border-brand-teal shadow-sm'
                        : 'bg-[var(--color-surface)] text-ink-secondary border-[var(--color-border)] hover:border-brand-teal hover:text-brand-teal'
                    }`}>
                    {role === 'CUSTOMER' ? 'Customer' : 'Delivery Agent'}
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full flex justify-center items-center gap-2 mt-2">
              {loading ? 'Creating account...' : 'Create account'}
            </button>
          </form>
        </div>

        <p className="mt-5 text-center text-sm text-ink-secondary">
          Have an account? <Link to="/login" className="text-brand-teal font-semibold hover:text-brand-tealDark">Sign in</Link>
        </p>
      </div>
    </div>
  )
}
