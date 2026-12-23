import { isAuthPreviewRoute } from './authRoutes'

/** Keep the app shell and worker on the same version during auth, account
 * changes and unsaved submissions; a worker activation is not user consent. */
export function canOfferAppUpdate(input: {
  path: string
  coreAllowed: boolean
  authBusy: boolean
  sessionChecking: boolean
  hasBlockers: boolean
  pendingMutations: number
}): boolean {
  return input.coreAllowed && !input.authBusy && !input.sessionChecking &&
    !isAuthPreviewRoute(input.path) &&
    !/^\/(?:emergency|tabs\/add)\/?$/i.test(input.path) &&
    !input.hasBlockers && input.pendingMutations === 0
}
