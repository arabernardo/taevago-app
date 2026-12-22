import { MOCK_ORIGIN } from '@/services/location'
import { offsetMeters } from '@/services/geo'
import type { Place, Review } from '@/types'

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
const at = (dxM: number, dyM: number) => offsetMeters(MOCK_ORIGIN, dxM, dyM)

type Seed = Omit<Place, 'createdBy' | 'confirmedBy' | 'source' | 'createdAt' | 'lastConfirmedAt'> &
  Partial<Pick<Place, 'createdBy' | 'confirmedBy' | 'source'>> & { seen: number }

const rows: Seed[] = [
  {
    id: 'p1', name: 'Plaza Mayor Mall - Food Court CR', type: 'mall', access: 'free', location: at(60, 40),
    locationHint: '2F, beside the food court', hours: { opensAt: '10:00', closesAt: '21:00' }, status: 'live',
    features: { bidet: { yes: 9, total: 10 }, tissue: { yes: 4, total: 10 }, soap: { yes: 10, total: 10 }, pwd: { yes: 8, total: 8 }, baby_changing: { yes: 5, total: 6 }, no_queue: { yes: 3, total: 9 } },
    ratingAvg: 4.6, ratingCount: 41, seen: 1,
  },
  {
    id: 'p2', name: 'Bilis Gas Station CR', type: 'gas_station', access: 'free', location: at(-180, 90),
    locationHint: 'Behind the convenience store', hours: null, status: 'live',
    features: { bidet: { yes: 3, total: 5 }, soap: { yes: 2, total: 5 }, tissue: { yes: 1, total: 5 } },
    ratingAvg: 3.2, ratingCount: 12, seen: 3,
  },
  {
    id: 'p3', name: 'Sampaguita Park Public CR', type: 'park', access: 'paid', pricePhp: 5, location: at(250, -220),
    locationHint: 'Near the jogging path entrance', hours: { opensAt: '05:00', closesAt: '19:00' }, status: 'live',
    features: { bidet: { yes: 1, total: 3 }, pwd: { yes: 0, total: 2 } },
    ratingAvg: 2.4, ratingCount: 18, seen: 6,
  },
  {
    id: 'p4', name: 'Kapehan ni Aling Nena - CR', type: 'restaurant', access: 'customers_only', location: at(-90, -140),
    locationHint: 'Ask the cashier, buy a coffee first', hours: { opensAt: '07:00', closesAt: '23:00' }, status: 'live',
    features: { bidet: { yes: 6, total: 6 }, tissue: { yes: 6, total: 6 }, soap: { yes: 6, total: 6 } },
    ratingAvg: 4.8, ratingCount: 22, seen: 2,
  },
  {
    id: 'p5', name: 'Terminal 1 Bus Terminal CR', type: 'terminal', access: 'paid', pricePhp: 10, location: at(520, 310),
    locationHint: 'Ticket booth gives you a tissue', hours: null, status: 'live',
    features: { pwd: { yes: 4, total: 9 }, bidet: { yes: 2, total: 9 }, no_queue: { yes: 1, total: 8 } },
    ratingAvg: 2.9, ratingCount: 30, seen: 4,
  },
  {
    id: 'p6', name: 'City Hall Annex Public CR', type: 'public', access: 'free', location: at(-400, 260),
    locationHint: 'Ground floor, left of the lobby', hours: { opensAt: '08:00', closesAt: '17:00' }, status: 'live',
    features: { bidet: { yes: 5, total: 7 }, pwd: { yes: 6, total: 6 } },
    ratingAvg: 3.8, ratingCount: 9, seen: 9,
  },
  {
    id: 'p7', name: '24/7 Convenience Store CR', type: 'other', access: 'needs_key', location: at(140, -70),
    locationHint: 'Ask the cashier for the key', hours: { kind: 'always' }, status: 'live',
    features: { bidet: { yes: 5, total: 7 }, tissue: { yes: 0, total: 5 }, gender_neutral: { yes: 4, total: 4 } },
    ratingAvg: 4.1, ratingCount: 14, seen: 1,
  },
  {
    id: 'p8', name: 'Casa Bonita Hotel - Lobby CR', type: 'other', access: 'customers_only', location: at(-30, 210),
    locationHint: 'Lobby level, walk like you belong', hours: null, status: 'live',
    features: { bidet: { yes: 6, total: 6 }, tissue: { yes: 6, total: 6 }, soap: { yes: 6, total: 6 }, pwd: { yes: 4, total: 4 }, baby_changing: { yes: 3, total: 3 } },
    ratingAvg: 4.9, ratingCount: 6, seen: 12,
  },
  {
    id: 'p9', name: 'Barangay Basketball Court CR', type: 'public', access: 'free', location: at(330, 120),
    hours: null, status: 'pending', features: {}, ratingAvg: 4, ratingCount: 1,
    createdBy: 'u_juan', confirmedBy: ['u_ana'], seen: 1,
  },
  {
    id: 'p10', name: 'Mega Supermarket CR', type: 'mall', access: 'free', location: at(-260, -300),
    locationHint: 'Back of the store, near the bakery', hours: { opensAt: '08:00', closesAt: '22:00' }, status: 'live',
    features: { soap: { yes: 5, total: 6 }, tissue: { yes: 2, total: 6 } },
    ratingAvg: 3.5, ratingCount: 25, seen: 5,
  },
  {
    id: 'p11', name: 'Old Gas Stop (reported closed)', type: 'gas_station', access: 'free', location: at(100, 100),
    hours: null, status: 'closed', features: {}, ratingAvg: 2, ratingCount: 4, seen: 40,
  },
  {
    id: 'p12', name: 'Manok Express Drive-thru CR', type: 'restaurant', access: 'customers_only', location: at(700, -150),
    hours: { opensAt: '06:00', closesAt: '23:59' }, status: 'live',
    features: { tissue: { yes: 4, total: 5 }, soap: { yes: 5, total: 5 }, baby_changing: { yes: 2, total: 3 } },
    ratingAvg: 3.9, ratingCount: 8, seen: 7,
  },
  {
    id: 'p13', name: 'Riverside Park Restroom', type: 'park', access: 'free', location: at(-650, 450),
    hours: { opensAt: '05:00', closesAt: '20:00' }, status: 'live', features: { bidet: { yes: 0, total: 4 } },
    ratingAvg: 2.1, ratingCount: 11, seen: 15,
  },
  {
    id: 'p14', name: 'University Library CR', type: 'public', access: 'free', location: at(900, 600),
    locationHint: '3F, quiet and clean', hours: { opensAt: '07:00', closesAt: '19:00' }, status: 'live',
    features: { bidet: { yes: 12, total: 14 }, soap: { yes: 14, total: 16 }, pwd: { yes: 6, total: 6 } },
    ratingAvg: 4.3, ratingCount: 16, seen: 2,
  },
  {
    id: 'p15', name: 'Palengke Public Toilet (from OpenStreetMap)', type: 'public', access: 'paid', pricePhp: 5, location: at(-500, -60),
    hours: null, status: 'pending', source: 'osm_seed', features: {}, ratingAvg: 0, ratingCount: 0,
    createdBy: 'osm', confirmedBy: [], seen: 1,
  },
]

export const seedPlaces = (): Place[] =>
  rows.map(({ seen, ...r }) => ({
    createdBy: 'u_seed', confirmedBy: [], source: 'user', ...r,
    createdAt: daysAgo(seen + 20), lastConfirmedAt: daysAgo(seen),
  }))

export const seedReviews = (): Review[] => [
  { id: 'r1', placeId: 'p1', userId: 'u_marco', userName: 'Marco', stars: 5, comment: 'Super linis, may bidet!', featureVotes: { bidet: true, soap: true, pwd: true }, createdAt: daysAgo(1) },
  { id: 'r2', placeId: 'p1', userId: 'u_jen', userName: 'Jen', stars: 4, comment: 'Medyo pila sa lunch, pero ok.', featureVotes: { bidet: true, no_queue: false }, createdAt: daysAgo(4) },
  { id: 'r3', placeId: 'p3', userId: 'u_ben', userName: 'Ben', stars: 2, comment: 'Walang tissue, tabo lang.', featureVotes: { tissue: false, bidet: true }, createdAt: daysAgo(6) },
  { id: 'r4', placeId: 'p4', userId: 'u_lia', userName: 'Lia', stars: 5, comment: 'Worth the coffee. Spotless.', featureVotes: { bidet: true, tissue: true, soap: true }, createdAt: daysAgo(2) },
  { id: 'r5', placeId: 'p7', userId: 'u_ana', userName: 'Ana', stars: 4, comment: 'Ask the cashier. Gender-neutral, very clean.', featureVotes: { gender_neutral: true, bidet: true }, createdAt: daysAgo(3) },
  { id: 'r6', placeId: 'p5', userId: 'u_juan', userName: 'Juan', stars: 3, comment: 'May bayad, pero malaki.', featureVotes: { pwd: true }, createdAt: daysAgo(9) },
]
