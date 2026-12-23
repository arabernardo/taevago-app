import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const sql = readFileSync(new URL('../supabase/migrations/20261223000100_shared_restrooms.sql', import.meta.url), 'utf8')
const tables = ['places', 'reviews', 'feature_votes', 'confirmations', 'reports']
for (const table of tables) {
  assert.match(sql, new RegExp('create table public\\.' + table + ' \\('))
  assert.match(sql, new RegExp('alter table public\\.' + table + ' enable row level security;'))
}
assert.match(sql, /revoke all on public\.places, public\.reviews, public\.feature_votes, public\.confirmations, public\.reports\s+from public, anon, authenticated;/)
const grants = [...sql.matchAll(/^grant\b[^;]*;/gim)].map(match => match[0]).filter(s => /^grant execute/i.test(s))
assert.equal(grants.length, 1, 'Only the read RPCs should be granted in D1')
for (const rpc of ['taevago_nearby', 'taevago_place', 'taevago_reviews', 'taevago_me']) assert.ok(grants[0].includes(rpc))
for (const rpc of ['taevago_create_place', 'taevago_confirm', 'taevago_create_review', 'taevago_create_report']) assert.ok(!grants[0].includes(rpc))
assert.match(sql, /\bbegin;[\s\S]*\bcommit;\s*$/i)
console.log('D1 migration static checks passed (SQL execution still required).')
