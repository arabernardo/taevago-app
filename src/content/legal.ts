/**
 * Privacy Policy and Terms of Use text. The project owner supplies the final
 * wording; until then the pages show a clear "not yet published" notice.
 *
 * Plain text only (rendered with text interpolation, never as HTML).
 * To publish: set lastUpdated (e.g. '2027-01-15') and add sections, e.g.
 *   sections: [{ heading: 'What we collect', paragraphs: ['…', '…'] }]
 */
export interface LegalSection {
  heading: string
  paragraphs: string[]
}

export interface LegalDocument {
  title: string
  lastUpdated: string | null
  sections: LegalSection[]
}

export const LEGAL_DOCUMENTS = {
  privacy: { title: 'Privacy Policy', lastUpdated: null, sections: [] },
  terms: { title: 'Terms of Use', lastUpdated: null, sections: [] },
} satisfies Record<string, LegalDocument>

export type LegalKind = keyof typeof LEGAL_DOCUMENTS

export const isLegalPublished = (doc: LegalDocument) => doc.lastUpdated !== null && doc.sections.length > 0
