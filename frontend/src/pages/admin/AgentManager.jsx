import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import api from '../../lib/api'
import Layout from '../../components/Layout'

export default function AgentManager() {
  const [agents, setAgents] = useState([])
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => { api.get('/admin/agents').then(({ data }) => setAgents(data.data)) }, [])

  const set = field => e => setForm(f => ({ ...f, [field]: e.target.value }))

  async function handleCreate(e) {
    e.preventDefault()
    setError(''); setSuccess('')
    try {
      const { data } = await api.post('/admin/agents', form)
      setAgents(a => [...a, data.data])
      setForm({ name: '', email: '', password: '', phone: '' })
      setSuccess('Agent created successfully')
    } catch { setError('Failed to create agent. Email may already exist.') }
  }

  return (
    <Layout>
      <div className="mb-8">
        <h1 className="font-display text-3xl text-ink">Agents</h1>
        <p className="text-ink-secondary text-sm mt-1">{agents.length} agent{agents.length !== 1 ? 's' : ''} registered</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card">
          <h2 className="font-semibold text-ink mb-4">Create Agent</h2>
          {error && <div className="mb-3 px-3 py-2 bg-pastel-rose border border-red-200 rounded-xl text-xs text-red-700">{error}</div>}
          {success && <div className="mb-3 px-3 py-2 bg-pastel-mint border border-green-200 rounded-xl text-xs text-green-700">{success}</div>}
          <form onSubmit={handleCreate} className="space-y-3">
            <input placeholder="Full name" value={form.name} onChange={set('name')} required className="input-field" />
            <input type="email" placeholder="Email address" value={form.email} onChange={set('email')} required className="input-field" />
            <input type="password" placeholder="Password" value={form.password} onChange={set('password')} required className="input-field" />
            <input placeholder="Phone (optional)" value={form.phone} onChange={set('phone')} className="input-field" />
            <button type="submit" className="btn-primary w-full flex justify-center">Create Agent</button>
          </form>
        </div>

        <div className="lg:col-span-2 space-y-3">
          {agents.length === 0 && (
            <div className="card text-center py-12">
              <p className="text-3xl mb-3">👥</p>
              <p className="text-ink-secondary text-sm">No agents yet. Create your first one.</p>
            </div>
          )}
          {agents.map(agent => (
            <div key={agent.id} className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] shadow-card p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-pastel-mint flex items-center justify-center text-brand-tealDark font-bold text-sm">
                  {agent.name[0].toUpperCase()}
                </div>
                <div>
                  <Link to={`/admin/agents/${agent.id}`} className="font-semibold text-ink text-sm hover:text-brand-teal transition-colors">
                    {agent.name}
                  </Link>
                  <p className="text-xs text-ink-secondary">{agent.email}{agent.phone ? ` · ${agent.phone}` : ''}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${agent.location ? 'bg-pastel-mint text-green-700' : 'bg-cream text-ink-muted'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${agent.location ? 'bg-green-500' : 'bg-ink-muted'}`} />
                  {agent.location ? 'Online' : 'Offline'}
                </span>
                <Link to={`/admin/agents/${agent.id}`}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--chip-teal-bg)] hover:opacity-80 transition-opacity"
                  style={{ color: 'var(--chip-teal-text)' }}>
                  View
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Layout>
  )
}
