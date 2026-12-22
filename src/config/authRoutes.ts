/** Staged public screens. Expand explicitly when callbacks and legal pages exist. */
export function isAuthPreviewRoute(path: string): boolean {
  return /^\/(?:welcome|login|register|forgot-password|reset-password|verify-email|auth\/(?:callback|google-callback))\/?$/i.test(path)
}
