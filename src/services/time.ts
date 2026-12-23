import { CLOSING_SOON_MINUTES } from '@/constants/rules'
import { WEEKDAYS, type Availability, type DailyHours, type OpeningHours, type Place, type Weekday } from '@/types'

const philippineClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Manila', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const DAY_MINUTES = 1440
type ScheduleDay = DailyHours | 'closed' | undefined

function localTime(now: Date): { day: Weekday; previous: Weekday; minute: number } | null {
  if (!Number.isFinite(now.getTime())) return null
  const parts = philippineClock.formatToParts(now)
  const read = (type: string) => parts.find(part => part.type === type)?.value
  const day = WEEKDAYS.findIndex(value => value === read('weekday')?.toLowerCase())
  const minute = Number(read('hour')) * 60 + Number(read('minute'))
  if (day < 0 || !Number.isFinite(minute)) return null
  return { day: WEEKDAYS[day], previous: WEEKDAYS[(day + 6) % 7], minute }
}

function toMinutes(value: unknown, closing = false): number | null {
  if (closing && value === '24:00') return DAY_MINUTES
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null
  const [h, m] = value.split(':').map(Number)
  return h * 60 + m
}

function range(day: ScheduleDay): { open: number; close: number } | null {
  if (!day || day === 'closed') return null
  const open = toMinutes(day.opensAt)
  const close = toMinutes(day.closesAt, true)
  // Equal times are ambiguous: explicitly record 24-hour opening instead.
  return open === null || close === null || open === close ? null : { open, close }
}

function daySchedule(hours: OpeningHours, day: Weekday): ScheduleDay {
  if ('kind' in hours) return hours.kind === 'weekly' ? hours.days?.[day] : undefined
  return hours
}

/** Calculate reported availability, not real-time occupancy or a guarantee of access. */
export function scheduleAvailability(hours: OpeningHours | null | undefined, now = new Date()): Availability {
  const time = localTime(now)
  if (!hours || typeof hours !== 'object' || !time) return { state: 'unknown' }
  if ('kind' in hours && hours.kind === 'always') return { state: 'scheduled_open' }
  const today = daySchedule(hours, time.day)
  const previous = range(daySchedule(hours, time.previous))
  const current = range(today)
  const minute = time.minute
  let remaining: number | null = null
  // Yesterday's overnight range can still be open this morning.
  if (previous && previous.close < previous.open && minute < previous.close) {
    remaining = previous.close - minute
  }
  if (current && minute >= current.open) {
    const end = current.close < current.open ? current.close + DAY_MINUTES : current.close
    if (minute < end) remaining = Math.max(remaining ?? 0, end - minute)
  }
  if (remaining !== null) {
    return remaining <= CLOSING_SOON_MINUTES
      ? { state: 'closing_soon', minutesUntilClose: remaining }
      : { state: 'scheduled_open' }
  }
  return { state: current || today === 'closed' ? 'scheduled_closed' : 'unknown' }
}

export function availabilityAt(place: Pick<Place, 'status' | 'hours'>, now = new Date()): Availability {
  if (place.status === 'closed') return { state: 'reported_closed' }
  if (place.status !== 'live' && place.status !== 'pending') return { state: 'unavailable' }
  return scheduleAvailability(place.hours, now)
}

export function isScheduledOpen(availability: Availability): boolean {
  return availability.state === 'scheduled_open' || availability.state === 'closing_soon'
}

export function availabilityLabel(availability: Availability): string {
  switch (availability.state) {
    case 'scheduled_open': return 'Scheduled open'
    case 'closing_soon': return `Closes in ~${availability.minutesUntilClose} min (scheduled)`
    case 'scheduled_closed': return 'Scheduled closed'
    case 'reported_closed': return 'Reported closed'
    case 'unavailable': return 'Unavailable'
    case 'unknown': return 'Hours unknown'
  }
}

export function availabilityColor(availability: Availability): 'success' | 'warning' | 'medium' {
  if (availability.state === 'scheduled_open') return 'success'
  return availability.state === 'unknown' || availability.state === 'closing_soon' ? 'warning' : 'medium'
}

function formatDay(day: ScheduleDay): string {
  if (day === 'closed') return 'Closed'
  return range(day) && day ? `${day.opensAt} – ${day.closesAt}` : 'Hours unknown'
}

export function formatHours(hours: OpeningHours | null, now = new Date()): string {
  if (!hours || typeof hours !== 'object') return 'Hours unknown'
  if ('kind' in hours) {
    if (hours.kind === 'always') return 'Reported 24 hours'
    if (hours.kind !== 'weekly') return 'Hours unknown'
    const time = localTime(now)
    if (!time) return 'Hours unknown'
    const previousDay = daySchedule(hours, time.previous)
    const previous = range(previousDay)
    const today = formatDay(daySchedule(hours, time.day))
    if (previous && previous.close < previous.open && time.minute < previous.close && previousDay && previousDay !== 'closed') {
      return `Overnight until ${previousDay.closesAt}; today: ${today} (PH time)`
    }
    return `Today: ${today} (PH time)`
  }
  return range(hours) ? `Daily ${formatDay(hours)} (PH time)` : 'Hours unknown'
}

export function timeAgo(iso: string | null, now: Date = new Date()): string {
  const timestamp = iso ? Date.parse(iso) : NaN
  const elapsed = now.getTime() - timestamp
  if (!Number.isFinite(elapsed) || elapsed < 0) return 'unknown'
  const mins = Math.floor(elapsed / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} hr ago`
  const days = Math.floor(hrs / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}

/** Legacy newly-created places filled lastConfirmedAt with createdAt even without confirmation. */
export function confirmedAt(place: Pick<Place, 'lastConfirmedAt' | 'createdAt' | 'confirmedBy' | 'confirmationCount' | 'ratingCount'>, now = new Date()): string | null {
  const stamp = place.lastConfirmedAt
  if (!stamp || (stamp === place.createdAt && !(place.confirmationCount ?? place.confirmedBy?.length) && !place.ratingCount)) return null
  const timestamp = Date.parse(stamp)
  return Number.isFinite(timestamp) && timestamp <= now.getTime() ? stamp : null
}

export function confirmationLabel(place: Parameters<typeof confirmedAt>[0], now = new Date()): string {
  const stamp = confirmedAt(place, now)
  return stamp ? `Last confirmed ${timeAgo(stamp, now)}` : 'Confirmation date unknown'
}
