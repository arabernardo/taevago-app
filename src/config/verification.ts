export const RESEND_COOLDOWN_MS = 60_000

/** Accept only a single PKCE code. Never accept access tokens or arbitrary redirects. */
export function readConfirmationCode(url: URL): string | null {
  if (url.hash || url.searchParams.has('error') || url.searchParams.has('error_code') ||
      url.searchParams.has('error_description') || url.searchParams.has('access_token') ||
      url.searchParams.has('refresh_token') || url.searchParams.has('provider_token') ||
      url.searchParams.has('provider_refresh_token') || url.searchParams.has('id_token')) return null
  const codes = url.searchParams.getAll('code')
  return codes.length === 1 && codes[0].length > 0 && codes[0].length <= 2048 &&
    /^[A-Za-z0-9_-]+$/.test(codes[0]) ? codes[0] : null
}

export function remainingCooldown(deadline: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000))
}
