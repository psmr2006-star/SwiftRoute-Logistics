const jwt = require('jsonwebtoken')
process.env.JWT_SECRET = 'test_secret'

const { verifyToken } = require('../middleware/auth')
const { requireRole } = require('../middleware/roleGuard')

function mockRes() {
  const res = {}
  res.status = jest.fn().mockReturnValue(res)
  res.json = jest.fn().mockReturnValue(res)
  return res
}

describe('verifyToken', () => {
  test('calls next with req.user set when token is valid', () => {
    const token = jwt.sign({ userId: 'u1', role: 'CUSTOMER' }, 'test_secret', { expiresIn: '1h' })
    const req = { headers: { authorization: `Bearer ${token}` } }
    const res = mockRes()
    const next = jest.fn()

    verifyToken(req, res, next)

    expect(next).toHaveBeenCalled()
    expect(req.user).toEqual({ userId: 'u1', role: 'CUSTOMER', iat: expect.any(Number), exp: expect.any(Number) })
  })

  test('returns 401 when no token provided', () => {
    const req = { headers: {} }
    const res = mockRes()
    verifyToken(req, res, jest.fn())
    expect(res.status).toHaveBeenCalledWith(401)
  })

  test('returns 401 for invalid token', () => {
    const req = { headers: { authorization: 'Bearer bad.token.here' } }
    const res = mockRes()
    verifyToken(req, res, jest.fn())
    expect(res.status).toHaveBeenCalledWith(401)
  })
})

describe('requireRole', () => {
  test('calls next when user has required role', () => {
    const req = { user: { userId: 'u1', role: 'ADMIN' } }
    const next = jest.fn()
    requireRole('ADMIN')(req, mockRes(), next)
    expect(next).toHaveBeenCalled()
  })

  test('returns 403 when user has wrong role', () => {
    const req = { user: { userId: 'u1', role: 'CUSTOMER' } }
    const res = mockRes()
    requireRole('ADMIN')(req, res, jest.fn())
    expect(res.status).toHaveBeenCalledWith(403)
  })
})
