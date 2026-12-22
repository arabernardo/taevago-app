/** Staged public screens. Expand explicitly when callbacks and legal pages exist. */
export function isAuthPreviewRoute(path: string): boolean {
  return /^\/(?:welcome|login|register|verify-email|auth\/callback)\/?$/i.test(path)
}
