import { describe, expect, it } from 'vitest'
import { DEFAULT_MAP_STYLE_URL, isMapCoordinate, mapCoordinates, radiusBounds, resolveMapStyleUrl } from './map'
import { haversineM } from '@/services/geo'

describe('street map configuration', () => {
  it('defaults to the documented OpenFreeMap Liberty style without a key', () => {
    expect(resolveMapStyleUrl()).toBe(DEFAULT_MAP_STYLE_URL)
    expect(resolveMapStyleUrl('  ')).toBe(DEFAULT_MAP_STYLE_URL)
    expect(resolveMapStyleUrl(' https://example.com/style.json ')).toBe('https://example.com/style.json')
  })

  it.each(['http://example.com/style.json', 'file:///style.json', 'garbage', 'https://user:password@example.com/style.json'])(
    'rejects unsafe or invalid style URL %s',
    url => expect(() => resolveMapStyleUrl(url)).toThrow(/HTTPS/),
  )

  it('converts the application coordinates to longitude-first order and rejects invalid values', () => {
    expect(mapCoordinates({ lat: 14.5547, lng: 121.0244 })).toEqual([121.0244, 14.5547])
    expect(isMapCoordinate({ lat: 91, lng: 1 })).toBe(false)
    expect(isMapCoordinate({ lat: 0, lng: 181 })).toBe(false)
    expect(() => mapCoordinates({ lat: NaN, lng: 121 })).toThrow()
  })

  it('uses a geographic radius for camera bounds rather than screen percentages', () => {
    const center = { lat: 14.5547, lng: 121.0244 }
    const [[west, south], [east, north]] = radiusBounds(center, 1000)
    expect(west).toBeLessThan(center.lng)
    expect(east).toBeGreaterThan(center.lng)
    expect(haversineM(center, { lat: north, lng: center.lng })).toBeCloseTo(1000, 2)
    expect(haversineM(center, { lat: south, lng: center.lng })).toBeCloseTo(1000, 2)
    expect(haversineM(center, { lat: center.lat, lng: east })).toBeCloseTo(1000, 1)
    expect(() => radiusBounds(center, 0)).toThrow()
  })
})
