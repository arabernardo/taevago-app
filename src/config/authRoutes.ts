/** Public screens, reachable without an account (auth flows and legal pages). */
export function isAuthPreviewRoute(path: string): boolean {
  return /^\/(?:welcome|login|register|forgot-password|reset-password|verify-email|privacy|terms|auth\/(?:callback|google-callback))\/?$/i.test(path)
}
