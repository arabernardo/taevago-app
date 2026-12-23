// Check the actual built files, not just the source configuration.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { JSDOM } from 'jsdom'

const dist = new URL('../dist/', import.meta.url)
const publicDir = new URL('../public/', import.meta.url)
const read = (path) => readFileSync(new URL(path, dist))
const manifest = JSON.parse(read('manifest.webmanifest').toString('utf8'))
const metadata = {
  id: '/', name: 'Taevago', short_name: 'Taevago',
  description: 'Find nearby comfort rooms when you need them.',
  lang: 'en', theme_color: '#0f9d8a', background_color: '#f6f7f9',
  display: 'standalone', start_url: '/', scope: '/', orientation: 'any',
}
for (const [key, value] of Object.entries(metadata)) {
  assert.equal(manifest[key], value, `Manifest ${key}`)
}

const expectedIcons = [
  ['icons/icon-192.png', 192, 'any'],
  ['icons/icon-512.png', 512, 'any'],
  ['icons/maskable-512.png', 512, 'maskable'],
]
assert.equal(manifest.icons.length, expectedIcons.length)
for (const [src, size, purpose] of expectedIcons) {
  assert.ok(manifest.icons.some(icon =>
    icon.src === src && icon.sizes === `${size}x${size}` &&
    icon.type === 'image/png' && icon.purpose === purpose), `Missing icon entry: ${src}`)
  const png = read(src)
  assert.deepEqual(png.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  assert.equal(png.readUInt32BE(16), size, `${src} width`)
  assert.equal(png.readUInt32BE(20), size, `${src} height`)
  assert.deepEqual(png, readFileSync(new URL(src, publicDir)), `${src} approved artwork changed`)
}

const dom = new JSDOM(read('index.html').toString('utf8'))
try {
  const doc = dom.window.document
  assert.equal(doc.querySelectorAll('link[rel="manifest"]').length, 1)
  assert.equal(doc.querySelector('link[rel="manifest"]').getAttribute('href'), '/manifest.webmanifest')
  assert.equal(doc.querySelector('meta[name="theme-color"]').getAttribute('content'), metadata.theme_color)
  assert.equal(doc.querySelector('meta[name="referrer"]')?.getAttribute('content'), 'no-referrer',
    'Callback URLs must not be sent as referrers')
  assert.equal(doc.querySelector('meta[name="description"]').getAttribute('content'), metadata.description)
  assert.equal(doc.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'), '/icons/icon-192.png')
  assert.equal(doc.querySelector('link[rel="icon"]').getAttribute('href'), '/favicon.ico')
  assert.deepEqual(read('favicon.ico'), readFileSync(new URL('favicon.ico', publicDir)))
  assert.match(doc.querySelector('meta[name="viewport"]').getAttribute('content'), /viewport-fit=cover/)
  // Registration is gated in usePWA/services/pwa.ts. Never enable an
  // injected registration script that could run in the native WebView.
  assert.ok(!doc.querySelector('script[src*="registerSW"]'))
  assert.ok(!existsSync(new URL('registerSW.js', dist)))
  assert.doesNotMatch(doc.documentElement.innerHTML, /serviceWorker\.register\s*\(/)
} finally {
  dom.window.close()
}
// Inspect the actual generated Workbox module with a minimal test double.
// This verifies build-time cache/route policy, not real browser cache storage
// or the worker lifecycle (those remain B7 acceptance checks).
assert.ok(existsSync(new URL('sw.js', dist)), 'Missing generated service worker')
let precache
let messageHandler
let claimed = false
let cleaned = false
let skipCount = 0
const routes = []
const workbox = {
  precacheAndRoute(entries) { precache = entries },
  clientsClaim() { claimed = true },
  cleanupOutdatedCaches() { cleaned = true },
  createHandlerBoundToURL(url) { return url },
  NavigationRoute: class {
    constructor(handler, options) { this.handler = handler; this.options = options }
  },
  registerRoute(route) { routes.push(route) },
}
const define = (modules, setup) => {
  assert.equal(modules.length, 1)
  assert.match(modules[0], /^\.\/workbox-/)
  assert.ok(existsSync(new URL(`${modules[0]}.js`, dist)))
  setup(workbox)
}
runInNewContext(read('sw.js').toString('utf8'), {
  define,
  self: {
    define,
    addEventListener(type, listener) {
      assert.equal(type, 'message')
      messageHandler = listener
    },
    skipWaiting() { skipCount++ },
  },
}, { timeout: 1000 })

assert.ok(Array.isArray(precache))
const cached = new Set(precache.map(entry => entry.url))
assert.equal(cached.size, precache.length, 'Duplicate precache URLs')
for (const path of cached) {
  assert.ok(!path.startsWith('/') && !path.includes(':') && !path.includes('..') && !/[?#]/.test(path), `Non-local cache entry: ${path}`)
  assert.ok(existsSync(new URL(path, dist)), `Missing cache entry: ${path}`)
}
for (const path of ['index.html', 'manifest.webmanifest', 'favicon.ico', ...expectedIcons.map(icon => icon[0])]) {
  assert.ok(cached.has(path), `Missing core precache entry: ${path}`)
}
for (const file of readdirSync(new URL('assets/', dist), { recursive: true })) {
  if (/\.(?:js|mjs|css|png|svg|webp|woff2?)$/.test(file)) {
    const path = `assets/${file.replaceAll('\\', '/')}`
    assert.ok(cached.has(path), `Missing built asset: ${path}`)
  }
}
assert.ok(!cached.has('icons/icon-1024.png'), 'Do not cache unused master artwork')
assert.equal(claimed, true, 'Missing clientsClaim in built sw.js; rebuild with npm run build before verification')
assert.equal(cleaned, true, 'Missing cleanupOutdatedCaches in built sw.js; rebuild with npm run build before verification')
assert.equal(routes.length, 1, 'Only app navigation fallback; no runtime caching')
assert.equal(routes[0].handler, '/index.html')
const matches = path => routes[0].options.allowlist.some(pattern => pattern.test(path))
for (const path of ['/', '/?source=app', '/tabs/explore', '/tabs/add', '/tabs/profile', '/settings', '/emergency', '/place/p1?source=explore', '/welcome', '/login', '/register?source=welcome', '/verify-email', '/auth/callback?code=example', '/auth/google-callback?code=example', '/forgot-password', '/reset-password?code=example', '/moderation', '/privacy', '/terms']) {
  assert.ok(matches(path), `Missing offline navigation: ${path}`)
}
for (const path of ['/api/places', '/assets/missing.js', '/anything-else', '/tabs/unknown', '/auth/unknown', '/register/unknown', '/auth/v1/token?grant_type=pkce', '/auth/v1/user', '/rest/v1/profiles', '/functions/v1/delete-account']) {
  assert.ok(!matches(path), `Unexpected offline navigation: ${path}`)
}
assert.equal(skipCount, 0, 'Worker must wait on updates')
messageHandler({ data: { type: 'OTHER' } })
assert.equal(skipCount, 0)
messageHandler({ data: { type: 'SKIP_WAITING' } })
assert.equal(skipCount, 1, 'Explicit activation message is required by B5')

// A bounded literal-pattern scan of shipped text files. Do not log the match.
// This is not a general secret scanner or a substitute for provider-side RLS.
function checkPublicText(text, path) {
  assert.ok(!/sb_secret_[A-Za-z0-9_-]{16,}/.test(text), `Possible private Supabase key in ${path}`)
  assert.ok(!/GOCSPX-[A-Za-z0-9_-]{12,}/.test(text), `Possible Google client secret in ${path}`)
  for (const match of text.matchAll(/eyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g)) {
    let payload
    try { payload = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8')) } catch { continue }
    assert.ok(!['service_role', 'authenticated'].includes(payload?.role),
      `Possible embedded privileged or user JWT in ${path}`)
  }
}
// Regression fixtures are synthetic and never included in dist.
assert.throws(() => checkPublicText('sb_secret_' + 'a'.repeat(20), 'fixture'), /Possible private/)
assert.throws(() => checkPublicText('GOCSPX-' + 'b'.repeat(20), 'fixture'), /Possible Google/)
const fakePayload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')
assert.throws(() => checkPublicText('eyJhbGciOiJIUzI1NiJ9.' + fakePayload + '.fixture', 'fixture'), /Possible embedded/)
checkPublicText('sb_publishable_example', 'fixture')
for (const file of readdirSync(dist, { recursive: true })) {
  if (/\.(?:js|mjs|css|html|json|map|webmanifest|svg|txt)$/i.test(file)) {
    checkPublicText(read(file).toString('utf8'), file)
  }
}
console.log('Authentication artifact checks passed: referrer policy, static-only precache, no recognized embedded private credentials.')
console.log(`PWA build verified: metadata, approved icons, HTML links, ${cached.size} local precache entries, app-route fallback, no runtime data caching or automatic registration/update activation.`)
