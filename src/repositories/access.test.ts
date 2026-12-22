import { describe, expect, it, vi } from 'vitest'
import { guardRepository, installRepositoryAccess } from './access'
describe('runtime repository gate', () => {
  it('blocks guests and rejects results after an account change', async () => {
    let id: string | null = null
    installRepositoryAccess(() => id)
    let resolve!: (value: string) => void
    const read = vi.fn(() => new Promise<string>(done => { resolve = done }))
    const repository = guardRepository({ read })
    await expect(repository.read()).rejects.toThrow('verified account')
    expect(read).not.toHaveBeenCalled()
    id = 'a'
    const pending = repository.read()
    id = 'b'
    resolve('private result')
    await expect(pending).rejects.toThrow('Account changed')
  })
})
