import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { IconPackage, IconTruck, IconChart, IconList, IconUsers, IconPlus, IconSignOut } from './Icons'

const NAV = {
  CUSTOMER: [
    { label: 'My Orders', path: '/customer/orders', Icon: IconList },
    { label: 'Place Order', path: '/customer/place-order', Icon: IconPlus },
  ],
  AGENT: [
    { label: 'Order Queue', path: '/agent/orders', Icon: IconTruck },
    { label: 'My Dashboard', path: '/agent/dashboard', Icon: IconChart },
  ],
  ADMIN: [
    { label: 'Dashboard', path: '/admin/dashboard', Icon: IconChart },
    { label: 'Orders', path: '/admin/orders', Icon: IconList },
    { label: 'Agents', path: '/admin/agents', Icon: IconUsers },
    { label: 'Analytics', path: '/admin/analytics', Icon: IconChart },
  ],
}

export default function Layout({ children }) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const { dark, toggle } = useTheme()
  const links = NAV[user?.role] || []

  function handleLogout() { logout(); navigate('/login') }

  return (
    <div className="flex min-h-screen bg-cream">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 flex flex-col bg-[var(--color-surface)] shadow-[1px_0_0_0_var(--color-border)] fixed h-full">
        {/* Logo */}
        <div className="px-5 py-5 shadow-[0_1px_0_0_var(--color-border)]">
          <span className="font-display text-xl text-ink">Swift<span className="text-brand-teal">Route</span></span>
          <p className="text-xs text-ink-muted mt-0.5 font-medium tracking-widest uppercase">{user?.role}</p>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-2 py-3 space-y-0.5">
          {links.map(({ label, path, Icon }) => {
            const active = location.pathname === path
            return (
              <Link key={path} to={path}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                  active ? 'bg-brand-teal/10 text-brand-teal' : 'text-ink-secondary hover:bg-cream hover:text-ink'
                }`}>
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </Link>
            )
          })}
        </nav>

        {/* User */}
        <div className="px-3 py-4 shadow-[0_-1px_0_0_var(--color-border)]">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-8 h-8 rounded-full bg-pastel-mint flex items-center justify-center text-brand-tealDark font-bold text-sm shrink-0">
              {user?.name?.[0]?.toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-ink truncate">{user?.name}</p>
              <p className="text-xs text-ink-muted truncate">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={toggle}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-ink-secondary hover:bg-cream hover:text-ink transition-colors font-medium mb-1"
          >
            {dark ? (
              <>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
                </svg>
                Light mode
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
                </svg>
                Dark mode
              </>
            )}
          </button>
          <button onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-ink-secondary hover:bg-cream hover:text-ink transition-colors font-medium">
            <IconSignOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 ml-64 min-h-screen">
        <div className="px-8 py-8">
          {children}
        </div>
      </main>
    </div>
  )
}
