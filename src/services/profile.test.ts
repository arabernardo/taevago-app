import { describe, it, expect } from 'vitest'
import { validateDisplayName } from './profile'
describe('display name editing', () => {
  it.each(['', '   ', 'a'.repeat(81)])('rejects invalid name %s', name => expect(validateDisplayName(name)).toBeTruthy())
  it('accepts trimmed names and Unicode', () => expect(validateDisplayName('  Ara 🌿  ')).toBe(''))
})
