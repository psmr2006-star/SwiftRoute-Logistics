const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const prisma = require('../config/db')

function makeToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  )
}

function safeUser(user) {
  const { passwordHash, ...rest } = user
  return rest
}

async function register(req, res, next) {
  try {
    const { name, email, password, phone } = req.body
    // Self-registration is always CUSTOMER — agents are created by admin only
    const role = 'CUSTOMER'

    if (!name || !email) {
      return res.status(400).json({ success: false, error: 'name and email are required' })
    }
    if (!password || password.trim().length < 4) {
      return res.status(400).json({ success: false, error: 'Password must be at least 4 characters' })
    }

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) return res.status(409).json({ success: false, error: 'Email already registered' })

    const passwordHash = await bcrypt.hash(password, 10)
    const user = await prisma.user.create({
      data: { name, email, passwordHash, phone, role: 'CUSTOMER' },
    })

    res.status(201).json({ success: true, data: { token: makeToken(user), user: safeUser(user) } })
  } catch (err) {
    next(err)
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body
    const user = await prisma.user.findUnique({ where: { email } })
    if (!user) return res.status(401).json({ success: false, error: 'Invalid credentials' })

    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) return res.status(401).json({ success: false, error: 'Invalid credentials' })

    res.json({ success: true, data: { token: makeToken(user), user: safeUser(user) } })
  } catch (err) {
    next(err)
  }
}

module.exports = { register, login }
