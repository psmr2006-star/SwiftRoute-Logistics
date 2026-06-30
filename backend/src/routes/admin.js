const { Router } = require('express')
const { verifyToken } = require('../middleware/auth')
const { requireRole } = require('../middleware/roleGuard')
const { getAllOrders, assignAgent, getAllAgents, createAgent, getAnalytics, getAgentDetail, updateOrderStatus } = require('../controllers/adminController')

const router = Router()

router.use(verifyToken, requireRole('ADMIN'))
router.get('/orders', getAllOrders)
router.patch('/orders/:id/assign', assignAgent)
router.patch('/orders/:id/status', updateOrderStatus)
router.get('/agents', getAllAgents)
router.post('/agents', createAgent)
router.get('/analytics', getAnalytics)
router.get('/agents/:id', getAgentDetail)

module.exports = router
