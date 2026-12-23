import type { NewReportInput, Profile, Report } from '@/types'
import type { ModerationRepository, ProfileRepository, ReportRepository } from '../types'
import { AppError } from '@/services/errors'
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

/** The local demo has no moderators; moderation exists only in the shared database. */
export class MockModerationRepository implements ModerationRepository {
  async isModerator(): Promise<boolean> {
    return false
  }
  async listOpenReports(): Promise<never> {
    throw new AppError('MODERATOR_ONLY')
  }
  async listHiddenOrClosedPlaces(): Promise<never> {
    throw new AppError('MODERATOR_ONLY')
  }
  async setPlaceStatus(): Promise<never> {
    throw new AppError('MODERATOR_ONLY')
  }
  async removeReview(): Promise<never> {
    throw new AppError('MODERATOR_ONLY')
  }
  async closeReport(): Promise<never> {
    throw new AppError('MODERATOR_ONLY')
  }
}
