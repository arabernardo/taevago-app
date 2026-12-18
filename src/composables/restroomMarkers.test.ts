import { describe, expect, it } from 'vitest'
import type { Feature, Point } from 'geojson'
import type { PlaceView } from '@/types'
import { restroomFeatures, restroomMarkerModels } from './restroomMarkers'

function place(id: string, lat = 14.555, lng = 121.025): PlaceView {
  return { id, name: id, status: 'live', location: { lat, lng } } as PlaceView
}
function cluster(revision = 1, count = 2): Feature<Point> {
  return { type: 'Feature', geometry: { type: 'Point', coordinates: [121.025, 14.555] },
    properties: { cluster: true, cluster_id: 4, point_count: count, revision } }
}

describe('Local restroom marker data', () => {
  it('creates only unique valid point features using longitude first and the active revision', () => {
    const places = [place('a'), place('a'), place('b', 91), place('c', NaN), place('d', 14, 181)]
    expect(restroomFeatures(places, 7)).toEqual({
      type: 'FeatureCollection', features: [{
        type: 'Feature', id: 'a', geometry: { type: 'Point', coordinates: [121.025, 14.555] },
        properties: { placeId: 'a', revision: 7 },
      }],
    })
  })

  it('deduplicates loaded tile copies and restores precise individual coordinates', () => {
    const a = place('a', 14.555678, 121.025123)
    const [f] = restroomFeatures([a], 1).features
    f.geometry.coordinates = [121.025, 14.555]
    const models = restroomMarkerModels([f, f, cluster(), cluster()], [a], 1)
    expect(models).toEqual([
      { kind: 'place', key: 'place:a', place: a, coordinates: [121.025123, 14.555678] },
      { kind: 'cluster', key: 'cluster:4', clusterId: 4, count: 2, coordinates: [121.025, 14.555] },
    ])
  })

  it('ignores stale tile revisions, unknown IDs, invalid positions and invalid groups', () => {
    const a = place('a')
    const [old] = restroomFeatures([a], 1).features
    const [unknown] = restroomFeatures([place('b')], 2).features
    const bad = cluster(2)
    bad.geometry.coordinates = [Infinity, 14]
    expect(restroomMarkerModels([old, unknown, cluster(1), cluster(2, 1), bad], [a], 2)).toEqual([])
  })

  it('represents empty filter results without any pins', () => {
    expect(restroomFeatures([], 1).features).toEqual([])
    expect(restroomMarkerModels([], [], 1)).toEqual([])
  })
})
