import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { JSDOM } from 'jsdom'

const dist = new URL('../dist-native/', import.meta.url)
const read = path => readFileSync(new URL(path, dist), 'utf8')
const files = readdirSync(dist, { recursive: true })
for (const file of files) {
  assert.doesNotMatch(file, /(^|[/\\])(?:sw\.js|registerSW\.js|manifest\.webmanifest|workbox-[^/\\]+\.js)$/i, 'PWA artifact in native build')
  if (!/\.(js|mjs|css|html|json|svg|txt)$/i.test(file)) continue
  const content = read(file)
  assert.ok(!/sb_secret_[A-Za-z0-9_-]{16,}|GOCSPX-[A-Za-z0-9_-]{12,}/.test(content), 'Possible private credential in native bundle')
  for (const match of content.matchAll(/eyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g)) {
    let payload
    try { payload = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8')) } catch { continue }
    assert.ok(!['service_role', 'authenticated'].includes(payload?.role), 'Possible privileged JWT in native bundle')
  }
}
const dom = new JSDOM(read('index.html'))
try {
  const doc = dom.window.document
  assert.equal(doc.querySelector('link[rel=manifest]'), null)
  assert.equal(doc.querySelector('meta[name=referrer]')?.content, 'no-referrer')
  assert.doesNotMatch(doc.documentElement.innerHTML, /serviceWorker\.register\s*\(/)
  for (const element of doc.querySelectorAll('script[src], link[rel=stylesheet]')) {
    const path = element.getAttribute('src') ?? element.getAttribute('href')
    assert.ok(path?.startsWith('/') && existsSync(new URL(path.slice(1), dist)), 'Missing local app asset')
  }
  assert.ok(existsSync(new URL('favicon.ico', dist)))
} finally { dom.window.close() }
console.log('Native build verified: local app assets, no PWA manifest/worker/registration injection or recognized private credentials.')
