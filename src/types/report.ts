export interface DailyReportMetrics {
  jobsFound24h: number;
  jobsShortlisted24h: number;
  duplicatesRemoved24h?: number;
  documentsPrepared24h?: number;
  applicationsSmtpAcceptedToday: number;
  applicationsDraftOrPendingToday: number;
  applicationsHeldForApproval?: number;
  applicationsActuallySubmitted24h?: number;
  applicationsFailedOrUncertain24h?: number;
  cumulativeApplicationsByStatus: Record<string, number>;
  employerRepliesReceived24h: number;
  repliesAwaitingResponse: number;
  interviewsScheduled: number;
  sourcesCheckedSummary?: { sourceKey: string; itemsFound: number; status: string }[];
  integrationsSummary?: { n8n: string; openclaw: string };
}

export interface SystemHealthStatus {
  pagesApi: 'healthy' | 'degraded' | 'failed';
  d1Database: 'healthy' | 'degraded' | 'failed';
  scheduler: 'healthy' | 'degraded' | 'failed';
  sources: { total: number; healthy: number; failing: number };
  smtp: 'configured' | 'unconfigured' | 'degraded' | 'verified';
  imap: 'configured' | 'unconfigured' | 'degraded' | 'verified';
  quotaWarnings: string[];
}

export interface DailyReportData {
  reportDateColombo: string; // YYYY-MM-DD
  reportTimeColombo: string; // e.g. 07:00 Asia/Colombo
  utcGeneratedAt: string;
  metrics: DailyReportMetrics;
  health: SystemHealthStatus;
}
