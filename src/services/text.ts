const tokens = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 1),
  )

/** Jaccard similarity of word sets, 0..1. Good enough for the mock; the backend can use pg_trgm. */
export function nameSimilarity(a: string, b: string): number {
  const ta = tokens(a)
  const tb = tokens(b)
  if (!ta.size || !tb.size) return 0
  let shared = 0
  ta.forEach((t) => tb.has(t) && shared++)
  return shared / (ta.size + tb.size - shared)
}
