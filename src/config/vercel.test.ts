import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import router from '../router'

type Header = { key: string; value: string }
type Rewrite = { source: string; destination: string }
const config = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
  framework: string
  installCommand: string
  buildCommand: string
  outputDirectory: string
  rewrites: Rewrite[]
  headers: { source: string; headers: Header[] }[]
}

// Model the deliberately simple exact paths and single-segment :id parameter.
// This validates the checked-in config, not the behavior of Vercel's CDN.
function resolvesToApp(path: string) {
  const pathname = new URL(path, 'https://example.invalid').pathname.replace(/\/$/, '') || '/'
  return pathname === '/' || config.rewrites.some(({ source, destination }) => {
    if (destination !== '/index.html') return false
    const sourcePattern = source.replace(':id', '[^/]+')
    return new RegExp('^' + sourcePattern + '$').test(pathname)
  })
}

describe('Vercel demo hosting configuration', () => {
  it('uses the locked install, verified Vite build and dist output', () => {
    expect(config.framework).toBe('vite')
    expect(config.installCommand).toBe('npm ci')
    expect(config.buildCommand).toBe('npm run build && npm run verify:pwa')
    expect(config.outputDirectory).toBe('dist')
  })

  it('covers every configured Vue route, including authentication callbacks', () => {
    for (const route of router.getRoutes()) {
      expect(resolvesToApp(route.path.replace(':id', 'sample-id')), route.path).toBe(true)
    }
    expect(resolvesToApp('/auth/google-callback?code=example')).toBe(true)
    expect(resolvesToApp('/reset-password?code=example')).toBe(true)
  })

  it('does not rewrite API requests or static files to HTML', () => {
    for (const path of ['/auth/v1/token', '/rest/v1/profiles', '/functions/v1/delete-account',
      '/assets/missing.js', '/icons/missing.png', '/manifest.webmanifest', '/sw.js',
      '/favicon.ico', '/unknown', '/place/id/extra']) {
      expect(resolvesToApp(path), path).toBe(false)
    }
  })

  it('sets demo indexing and referrer protections without caching callback responses', () => {
    const headersFor = (source: string) => Object.fromEntries(
      (config.headers.find(item => item.source === source)?.headers ?? []).map(h => [h.key, h.value]),
    )
    expect(headersFor('/:path*')).toMatchObject({
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'X-Robots-Tag': 'noindex, nofollow',
    })
    expect(headersFor('/sw.js')['Cache-Control']).toBe('no-cache')
    expect(headersFor('/auth/:callback')['Cache-Control']).toBe('no-store')
    expect(headersFor('/reset-password')['Cache-Control']).toBe('no-store')
  })
})
