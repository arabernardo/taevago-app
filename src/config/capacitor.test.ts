import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import config from '../../capacitor.config'

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const version = (name: string): string => lock.packages['node_modules/' + name].version

describe('Capacitor Android preparation', () => {
  it('preserves the Taevago identity and bundles the local production web files', () => {
    expect(config.appId).toBe('ph.taevago.app')
    expect(config.appName).toBe('Taevago')
    expect(config.webDir).toBe('dist-native')
    expect(config.server?.url).toBeUndefined()
    expect(config.server?.cleartext).not.toBe(true)
  })

  it('pins identical versions of the Capacitor runtime, CLI and Android platform', () => {
    const core = manifest.dependencies['@capacitor/core']
    expect(core).toMatch(/^8\.\d+\.\d+$/)
    for (const [name, declared] of [
      ['@capacitor/core', core],
      ['@capacitor/android', manifest.dependencies['@capacitor/android']],
      ['@capacitor/cli', manifest.devDependencies['@capacitor/cli']],
    ]) {
      expect(declared).toBe(core)
      expect(version(name)).toBe(core)
    }
  })

  it('keeps existing native plugins on the same major as the runtime', () => {
    for (const name of ['@capacitor/app', '@capacitor/app-launcher', '@capacitor/geolocation', '@capacitor/network', '@capacitor/preferences']) {
      expect(manifest.dependencies[name]).toMatch(/^8\.\d+\.\d+$/)
      expect(version(name)).toBe(manifest.dependencies[name])
    }
  })
})
