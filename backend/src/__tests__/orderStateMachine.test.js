const { canTransition, applyTransition } = require('../services/orderStateMachine')

describe('canTransition', () => {
  test('PENDING can transition to ASSIGNED', () => {
    expect(canTransition('PENDING', 'ASSIGNED')).toBe(true)
  })

  test('PENDING cannot transition to CANCELLED (agent cancellation removed — admin uses direct DB update)', () => {
    expect(canTransition('PENDING', 'CANCELLED')).toBe(false)
  })

  test('PENDING cannot skip to DELIVERED', () => {
    expect(canTransition('PENDING', 'DELIVERED')).toBe(false)
  })

  test('ASSIGNED can transition to PICKED_UP', () => {
    expect(canTransition('ASSIGNED', 'PICKED_UP')).toBe(true)
  })

  test('DELIVERED has no valid transitions', () => {
    expect(canTransition('DELIVERED', 'CANCELLED')).toBe(false)
  })

  test('CANCELLED has no valid transitions', () => {
    expect(canTransition('CANCELLED', 'PENDING')).toBe(false)
  })
})

describe('applyTransition', () => {
  test('returns updated status on valid transition', () => {
    const result = applyTransition('PENDING', 'ASSIGNED')
    expect(result).toBe('ASSIGNED')
  })

  test('throws on invalid transition', () => {
    expect(() => applyTransition('DELIVERED', 'CANCELLED')).toThrow(
      'Invalid transition: DELIVERED → CANCELLED'
    )
  })
})
