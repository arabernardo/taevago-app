import { describe, expect, it } from 'vitest'
import { LEGAL_DOCUMENTS, isLegalPublished } from '@/content/legal'
import { isAuthPreviewRoute } from '@/config/authRoutes'
import source from './LegalPage.vue?raw'

describe('Privacy Policy and Terms pages', () => {
  it('are reachable without an account', () => {
    for (const path of ['/privacy', '/terms', '/PRIVACY/']) expect(isAuthPreviewRoute(path)).toBe(true)
    for (const path of ['/moderation', '/privacy/extra']) expect(isAuthPreviewRoute(path)).toBe(false)
  })

  it('show "not published" until the owner supplies dated text', () => {
    expect(isLegalPublished(LEGAL_DOCUMENTS.privacy)).toBe(false)
    expect(isLegalPublished({ title: 'x', lastUpdated: '2027-01-01', sections: [] })).toBe(false)
    expect(isLegalPublished({ title: 'x', lastUpdated: null, sections: [{ heading: 'h', paragraphs: ['p'] }] })).toBe(false)
    expect(isLegalPublished({ title: 'x', lastUpdated: '2027-01-01', sections: [{ heading: 'h', paragraphs: ['p'] }] })).toBe(true)
  })

  it('render legal text as plain text, never as HTML', () => {
    expect(source).not.toMatch(/v-html|innerHTML/)
  })
})
