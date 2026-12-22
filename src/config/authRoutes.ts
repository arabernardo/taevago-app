/** Staged public screens. Expand explicitly when callbacks and legal pages exist. */
export function isAuthPreviewRoute(path: string): boolean {
  return /^\/(?:welcome|login|register)\/?$/i.test(path)
}
