import type { NewReportInput, Profile, Report } from '@/types'
import type { ProfileRepository, ReportRepository } from '../types'
import { ME, clone, delay, newId } from './config'
import { getDb, saveDb } from './db'

export class MockReportRepository implements ReportRepository {
  async create(input: NewReportInput): Promise<Report> {
    await delay()
    const report: Report = { id: newId('rep'), ...input, reporterId: ME.id, createdAt: new Date().toISOString() }
    getDb().reports.push(report)
    saveDb()
    return clone(report)
  }
}

export class MockProfileRepository implements ProfileRepository {
  async getMe(): Promise<Profile> {
    await delay()
    return clone(getDb().me)
  }
}
