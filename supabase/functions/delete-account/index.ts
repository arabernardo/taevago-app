import { createClient } from 'npm:@supabase/supabase-js@2.120.1'

// No client-supplied target ID. Authenticate both bearer and current password.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
}
function reply(status: number, body: object) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' })
  try {
    const token = /^Bearer ([^\s]+)$/i.exec(req.headers.get('authorization') ?? '')?.[1]
    if (!token) return reply(401, { error: 'Authentication required' })
    const url = Deno.env.get('SUPABASE_URL')!
    const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!
    if (!url || !secret || !publicKey) return reply(503, { error: 'Service unavailable' })
    const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
    const admin = createClient(url, secret, options)
    const { data: { user }, error: authError } = await admin.auth.getUser(token)
    if (authError || !user?.email || !user.email_confirmed_at) return reply(401, { error: 'Authentication required' })
    const body = await req.json()
    if (!body || Object.keys(body).some(key => !['password', 'confirmation'].includes(key)) ||
        body.confirmation !== 'DELETE' || typeof body.password !== 'string' ||
        body.password.length < 1 || body.password.length > 1024) return reply(400, { error: 'Invalid confirmation' })
    // A separate non-persistent, unprivileged client verifies the password.
    const verifier = createClient(url, publicKey, options)
    const { data, error } = await verifier.auth.signInWithPassword({ email: user.email, password: body.password })
    if (error || data.user?.id !== user.id || !data.session) return reply(403, { error: 'Reauthentication failed' })
    // Global signout revokes refresh tokens, including the temporary verifier session.
    const revoked = await admin.auth.admin.signOut(data.session.access_token, 'global')
    if (revoked.error) return reply(503, { error: 'Could not complete deletion' })
    const removed = await admin.auth.admin.deleteUser(user.id, false)
    if (removed.error) return reply(503, { error: 'Could not complete deletion' })
    return reply(200, { deleted: true })
  } catch {
    // Never log request bodies, passwords, tokens or raw provider errors.
    return reply(400, { error: 'Could not complete deletion' })
  }
})
