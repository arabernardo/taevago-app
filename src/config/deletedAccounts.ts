// Non-secret local tombstone prevents a stale SDK session from reopening a deleted account.
const prefix = 'taevago.deleted.'
const key = (id: string) => prefix + encodeURIComponent(id)
export function isDeletedAccount(id: string | undefined): boolean {
  if (!id) return false
  try { return localStorage.getItem(key(id)) === '1' } catch { return true }
}
export function markDeletedAccount(id: string): boolean {
  try { localStorage.setItem(key(id), '1'); return true } catch { return false }
}
