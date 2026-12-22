import type { NewReportInput, Profile, Report } from '@/types'
import type { ProfileRepository, ReportRepository } from '../types'
import { clone, delay, newId } from './config'
import { getDb, saveDb } from './db'
import { requireRepositoryAccess, assertRepositoryOwner } from '../access'

export class MockReportRepository implements ReportRepository {
  async create(input: NewReportInput): Promise<Report> {
    const owner = requireRepositoryAccess()
    await delay()
    assertRepositoryOwner(owner)
    const report: Report = { id: newId('rep'), ...input, reporterId: (owner ?? 'u_me'), createdAt: new Date().toISOString() }
    getDb(owner).reports.push(report)
    saveDb(owner)
    return clone(report)
  }
}

export class MockProfileRepository implements ProfileRepository {
  async getMe(): Promise<Profile> {
    const owner = requireRepositoryAccess()
    await delay()
    assertRepositoryOwner(owner)
    return clone(getDb(owner).me)
  }
}
