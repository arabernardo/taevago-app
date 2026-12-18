import { describe, expect, it } from 'vitest'
import { DEFAULT_MAP_STYLE_URL, isMapCoordinate, mapCoordinates, radiusBounds, resolveMapStyleUrl, searchRadiusFeature, SEARCH_RADIUS_SEGMENTS } from './map'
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

describe('geographic search radius', () => {
  const center = { lat: 14.5547, lng: 121.0244 }
  it.each([300, 500, 1000, 2000])('draws a closed %s-meter ring using the same distance as search', radius => {
    const feature = searchRadiusFeature(center, radius)
    expect(feature.geometry.type).toBe('Polygon')
    const [ring] = feature.geometry.coordinates
    expect(ring).toHaveLength(SEARCH_RADIUS_SEGMENTS + 1)
    expect(ring[ring.length - 1]).toEqual(ring[0])
    for (const [lng, lat] of ring) {
      expect(haversineM(center, { lat, lng })).toBeCloseTo(radius, 2)
    }
    const bounds = radiusBounds(center, radius)
    for (const [lng, lat] of ring) {
      expect(lng).toBeGreaterThanOrEqual(bounds[0][0] - 1e-9)
      expect(lng).toBeLessThanOrEqual(bounds[1][0] + 1e-9)
      expect(lat).toBeGreaterThanOrEqual(bounds[0][1] - 1e-9)
      expect(lat).toBeLessThanOrEqual(bounds[1][1] + 1e-9)
    }
    // GeoJSON outer rings are counterclockwise.
    const signedArea = ring.slice(1).reduce((sum, [lng, lat], i) =>
      sum + (ring[i][0] - center.lng) * (lat - center.lat) - (lng - center.lng) * (ring[i][1] - center.lat), 0)
    expect(signedArea).toBeGreaterThan(0)
  })

  it('keeps longitude continuous across the dateline without stretching around the world', () => {
    const nearDateline = { lat: 14.55, lng: 179.999 }
    const [ring] = searchRadiusFeature(nearDateline, 1000).geometry.coordinates
    expect(ring.some(([lng]) => lng > 180)).toBe(true)
    for (const [lng, lat] of ring) {
      expect(Math.abs(lng - nearDateline.lng)).toBeLessThan(0.02)
      expect(haversineM(nearDateline, { lat, lng })).toBeCloseTo(1000, 2)
    }
  })

  it('rejects invalid center coordinates and invalid radius values', () => {
    expect(() => searchRadiusFeature({ lat: 91, lng: 121 }, 1000)).toThrow()
    for (const radius of [0, -1, NaN, Infinity]) {
      expect(() => searchRadiusFeature(center, radius)).toThrow(/positive/)
    }
  })
})
