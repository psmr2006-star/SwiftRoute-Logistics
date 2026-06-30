import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import Register from './pages/Register'
import PlaceOrder from './pages/customer/PlaceOrder'
import TrackOrder from './pages/customer/TrackOrder'
import OrderHistory from './pages/customer/OrderHistory'
import OrderQueue from './pages/agent/OrderQueue'
import ActiveDelivery from './pages/agent/ActiveDelivery'
import Dashboard from './pages/admin/Dashboard'
import AgentManager from './pages/admin/AgentManager'
import OrderManager from './pages/admin/OrderManager'
import Analytics from './pages/admin/Analytics'
import AgentMonitor from './pages/admin/AgentMonitor'
import AgentDashboard from './pages/agent/AgentDashboard'
import BundleDelivery from './pages/agent/BundleDelivery'
import OrderDetail from './pages/customer/OrderDetail'
import AdminOrderDetail from './pages/admin/OrderDetail'

function RoleRedirect() {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role === 'CUSTOMER') return <Navigate to="/customer/orders" replace />
  if (user.role === 'AGENT') return <Navigate to="/agent/orders" replace />
  if (user.role === 'ADMIN') return <Navigate to="/admin/dashboard" replace />
  return <Navigate to="/login" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RoleRedirect />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          <Route path="/customer/place-order" element={<ProtectedRoute role="CUSTOMER"><PlaceOrder /></ProtectedRoute>} />
          <Route path="/customer/orders" element={<ProtectedRoute role="CUSTOMER"><OrderHistory /></ProtectedRoute>} />
          <Route path="/customer/orders/:id" element={<ProtectedRoute role="CUSTOMER"><OrderDetail /></ProtectedRoute>} />
          <Route path="/customer/orders/:id/track" element={<ProtectedRoute role="CUSTOMER"><TrackOrder /></ProtectedRoute>} />

          <Route path="/agent/dashboard" element={<ProtectedRoute role="AGENT"><AgentDashboard /></ProtectedRoute>} />
          <Route path="/agent/orders" element={<ProtectedRoute role="AGENT"><OrderQueue /></ProtectedRoute>} />
          <Route path="/agent/orders/:id/deliver" element={<ProtectedRoute role="AGENT"><ActiveDelivery /></ProtectedRoute>} />
          <Route path="/agent/bundle/active" element={<ProtectedRoute role="AGENT"><BundleDelivery /></ProtectedRoute>} />

          <Route path="/admin/dashboard" element={<ProtectedRoute role="ADMIN"><Dashboard /></ProtectedRoute>} />
          <Route path="/admin/agents" element={<ProtectedRoute role="ADMIN"><AgentManager /></ProtectedRoute>} />
          <Route path="/admin/orders" element={<ProtectedRoute role="ADMIN"><OrderManager /></ProtectedRoute>} />
          <Route path="/admin/orders/:id" element={<ProtectedRoute role="ADMIN"><AdminOrderDetail /></ProtectedRoute>} />
          <Route path="/admin/analytics" element={<ProtectedRoute role="ADMIN"><Analytics /></ProtectedRoute>} />
          <Route path="/admin/agents/:id" element={<ProtectedRoute role="ADMIN"><AgentMonitor /></ProtectedRoute>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
