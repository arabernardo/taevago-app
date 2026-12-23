import type { NewReportInput, Report } from '@/types'
import type { ReportRepository } from '../types'
import { sharedRpc } from './rpc'

export class SupabaseReportRepository implements ReportRepository {
  async create(input: NewReportInput): Promise<Report> {
    const report = await sharedRpc<Report>('taevago_create_report', { input }, true)
    return { ...report, note: report.note ?? undefined }
  }
}
