// Check the actual built files, not just the source configuration.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'

const dist = new URL('../dist/', import.meta.url)
const publicDir = new URL('../public/', import.meta.url)
const read = (path) => readFileSync(new URL(path, dist))
const manifest = JSON.parse(read('manifest.webmanifest').toString('utf8'))
const metadata = {
  id: '/', name: 'Taevago', short_name: 'Taevago',
  description: 'Find nearby comfort rooms when you need them.',
  lang: 'en', theme_color: '#0f9d8a', background_color: '#f6f7f9',
  display: 'standalone', start_url: '/tabs/explore', scope: '/', orientation: 'any',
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
  assert.equal(doc.querySelector('meta[name="description"]').getAttribute('content'), metadata.description)
  assert.equal(doc.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'), '/icons/icon-192.png')
  assert.equal(doc.querySelector('link[rel="icon"]').getAttribute('href'), '/favicon.ico')
  assert.deepEqual(read('favicon.ico'), readFileSync(new URL('favicon.ico', publicDir)))
  assert.match(doc.querySelector('meta[name="viewport"]').getAttribute('content'), /viewport-fit=cover/)
  // Explicit web-only registration is B4. Do not enable the plugin's injected
  // auto-registration script, which would also run in the native WebView.
  assert.ok(!doc.querySelector('script[src*="registerSW"]'))
  assert.ok(!existsSync(new URL('registerSW.js', dist)))
  assert.doesNotMatch(doc.documentElement.innerHTML, /serviceWorker\.register\s*\(/)
} finally {
  dom.window.close()
}
assert.ok(existsSync(new URL('sw.js', dist)), 'Expected generated but unregistered service worker')

console.log('PWA build verified: metadata, launch route, icon dimensions/artwork, HTML links and no injected service-worker registration.')
