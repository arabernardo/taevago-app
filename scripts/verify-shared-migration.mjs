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
const fix = readFileSync(new URL('../supabase/migrations/20261223000200_fix_create_place_coordinates.sql', import.meta.url), 'utf8')
assert.match(fix, /create or replace function public\.taevago_create_place\(input jsonb, user_lat double precision, user_lng double precision\)/)
assert.match(fix, /security definer set search_path = ''/)
assert.match(fix, /distance_m\(v_place_lat,v_place_lng,q\.lat,q\.lng\)/)
assert.match(fix, /check_near\(user_lat,user_lng,v_place_lat,v_place_lng\)/)
assert.match(fix, /input->>'access',v_place_lat,v_place_lng,nullif/)
assert.match(fix, /revoke all on function public\.taevago_create_place\(jsonb,double precision,double precision\) from public, anon, authenticated;/)
assert.doesNotMatch(fix, /^grant\b/im)
assert.match(fix, /\bbegin;[\s\S]*\bcommit;\s*$/i)
const d23 = readFileSync(new URL('../supabase/migrations/20261223000300_account_bound_contributions.sql', import.meta.url), 'utf8')
const exposed = ['taevago_nearby', 'taevago_duplicates', 'taevago_place', 'taevago_reviews', 'taevago_me', 'taevago_create_place', 'taevago_confirm', 'taevago_create_review', 'taevago_create_report']
for (const rpc of exposed) {
  const definition = new RegExp('create function public\\.' + rpc + '\\(expected_owner uuid[\\s\\S]*?\\$\\$;').exec(d23)?.[0]
  assert.ok(definition, rpc + ' must require expected_owner')
  assert.match(definition, /security definer set search_path = ''/)
  if (['taevago_create_place', 'taevago_confirm', 'taevago_create_review', 'taevago_create_report'].includes(rpc)) {
    assert.match(definition, /taevago_private\.require_writer\(expected_owner\)/)
  } else {
    assert.match(definition, /taevago_private\.require_actor\(expected_owner\)/)
  }
  assert.ok(d23.includes('drop function public.' + rpc + '(') || rpc === 'taevago_duplicates')
}
assert.match(d23, /expected_owner is distinct from v_actor/)
assert.match(d23, /alter table taevago_private\.contribution_testers enable row level security;/)
assert.match(d23, /revoke all on taevago_private\.contribution_testers from public, anon, authenticated;/)
assert.match(d23, /SHARED_TESTER_ONLY/)
assert.doesNotMatch(d23, /insert into taevago_private\.contribution_testers/i)
assert.doesNotMatch(d23, /^grant\s+(?!execute)/im)
assert.match(d23, /grant execute on function[\s\S]+?to authenticated;/)
assert.match(d23, /\bbegin;[\s\S]*\bcommit;\s*$/i)
console.log('D1–D3 migration static checks passed (SQL execution still required).')
