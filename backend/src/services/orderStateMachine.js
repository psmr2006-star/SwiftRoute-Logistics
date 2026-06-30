const TRANSITIONS = {
  PENDING:    ['ASSIGNED'],
  ASSIGNED:   ['PICKED_UP'],
  PICKED_UP:  ['IN_TRANSIT'],
  IN_TRANSIT: ['DELIVERED'],
  DELIVERED:  [],
  CANCELLED:  [],
}

function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to)
}

function applyTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid transition: ${from} → ${to}`)
  }
  return to
}

module.exports = { canTransition, applyTransition }
