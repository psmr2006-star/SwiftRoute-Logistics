const request = require('supertest')
const app = require('../app')
const prisma = require('../config/db')

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { contains: '@test.com' } } })
  await prisma.$disconnect()
})

describe('POST /api/auth/register', () => {
  test('creates a new customer and returns token', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      email: 'testuser@test.com',
      password: 'password123',
      role: 'CUSTOMER',
    })
    expect(res.status).toBe(201)
    expect(res.body.success).toBe(true)
    expect(res.body.data.token).toBeDefined()
    expect(res.body.data.user.email).toBe('testuser@test.com')
    expect(res.body.data.user.passwordHash).toBeUndefined()
  })

  test('returns 409 for duplicate email', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Dupe',
      email: 'dupe@test.com',
      password: 'password123',
      role: 'CUSTOMER',
    })
    const res = await request(app).post('/api/auth/register').send({
      name: 'Dupe2',
      email: 'dupe@test.com',
      password: 'password123',
      role: 'CUSTOMER',
    })
    expect(res.status).toBe(409)
  })
})

describe('POST /api/auth/login', () => {
  beforeAll(async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Login Test',
      email: 'logintest@test.com',
      password: 'password123',
      role: 'CUSTOMER',
    })
  })

  test('returns token for valid credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'logintest@test.com',
      password: 'password123',
    })
    expect(res.status).toBe(200)
    expect(res.body.data.token).toBeDefined()
  })

  test('returns 401 for wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'logintest@test.com',
      password: 'wrongpassword',
    })
    expect(res.status).toBe(401)
  })
})
