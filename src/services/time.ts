import type { OpeningHours } from '@/types'

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** `null` hours means open 24/7. */
export function isOpenNow(hours: OpeningHours | null, now: Date = new Date()): boolean {
  if (!hours) return true
  const cur = now.getHours() * 60 + now.getMinutes()
  const open = toMinutes(hours.opensAt)
  const close = toMinutes(hours.closesAt)
  return open <= close ? cur >= open && cur < close : cur >= open || cur < close
}

export function formatHours(hours: OpeningHours | null): string {
  return hours ? `${hours.opensAt} – ${hours.closesAt}` : 'Open 24 hours'
}

export function timeAgo(iso: string, now: Date = new Date()): string {
  const mins = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} hr ago`
  const days = Math.floor(hrs / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}
