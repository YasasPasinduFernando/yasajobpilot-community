import { DailyReportData, DailyReportMetrics, SystemHealthStatus } from '../types';

export function convertUtcToColombo(utcDate: Date): {
  colomboDate: string; // YYYY-MM-DD
  colomboTime: string; // HH:mm Asia/Colombo
} {
  // Asia/Colombo is fixed at UTC+5:30 with no daylight saving time shifts
  const colomboFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const colomboDate = colomboFormatter.format(utcDate);

  const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const colomboTime = `${timeFormatter.format(utcDate)} Asia/Colombo`;

  return { colomboDate, colomboTime };
}

export function buildMockDailyReportData(nowUtc: Date = new Date()): DailyReportData {
  const { colomboDate, colomboTime } = convertUtcToColombo(nowUtc);

  const metrics: DailyReportMetrics = {
    jobsFound24h: 0,
    jobsShortlisted24h: 0,
    applicationsSmtpAcceptedToday: 0,
    applicationsDraftOrPendingToday: 0,
    cumulativeApplicationsByStatus: {
      new: 0,
      shortlisted: 0,
      applied: 0,
      interview: 0,
      offer: 0,
      rejected: 0,
    },
    employerRepliesReceived24h: 0,
    repliesAwaitingResponse: 0,
    interviewsScheduled: 0,
  };

  const health: SystemHealthStatus = {
    pagesApi: 'healthy',
    d1Database: 'healthy',
    scheduler: 'healthy',
    sources: { total: 1, healthy: 1, failing: 0 },
    smtp: 'configured',
    imap: 'configured',
    quotaWarnings: [],
  };

  return {
    reportDateColombo: colomboDate,
    reportTimeColombo: colomboTime,
    utcGeneratedAt: nowUtc.toISOString(),
    metrics,
    health,
  };
}
