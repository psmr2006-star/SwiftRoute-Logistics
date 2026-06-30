const { Router } = require('express')
const { verifyToken } = require('../middleware/auth')
const { requireRole } = require('../middleware/roleGuard')
const { createOrder, getOrder, getMyOrders, getOrderRoute, cancelOrder } = require('../controllers/orderController')

const router = Router()

router.use(verifyToken)
router.post('/', requireRole('CUSTOMER'), createOrder)
router.get('/mine', requireRole('CUSTOMER'), getMyOrders)
router.delete('/:id', requireRole('CUSTOMER'), cancelOrder)
router.get('/:id/route', getOrderRoute)
router.get('/:id', getOrder)

module.exports = router
