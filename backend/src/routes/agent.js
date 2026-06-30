const { Router } = require('express')
const { verifyToken } = require('../middleware/auth')
const { requireRole } = require('../middleware/roleGuard')
const { getAssignedOrders, updateOrderStatus, getDashboard, createBundle, getActiveBundle, markBundleInTransit } = require('../controllers/agentController')

const router = Router()

router.use(verifyToken, requireRole('AGENT'))
router.get('/dashboard', getDashboard)
router.get('/orders', getAssignedOrders)
router.patch('/orders/:id/status', updateOrderStatus)
router.post('/bundle', createBundle)
router.get('/bundle/active', getActiveBundle)
router.patch('/bundle/transit', markBundleInTransit)

module.exports = router
