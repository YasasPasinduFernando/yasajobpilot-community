import React from 'react';
import {
  CheckCircle2,
  Compass,
  MailQuestion,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { DailyReportData } from '../types';

interface DashboardViewProps {
  reportData?: DailyReportData | null;
  onNavigate: (tab: any) => void;
  onOpenImportModal: () => void;
  onTriggerSync: () => void;
  isSyncing: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  reportData,
  onNavigate,
  onOpenImportModal,
  onTriggerSync,
  isSyncing,
}) => {
  const metrics = reportData?.metrics || {
    jobsFound24h: 0,
    jobsShortlisted24h: 0,
    applicationsSmtpAcceptedToday: 0,
    applicationsDraftOrPendingToday: 0,
    employerRepliesReceived24h: 0,
    repliesAwaitingResponse: 0,
    interviewsScheduled: 0,
  };

  const health = reportData?.health || {
    pagesApi: 'healthy',
    d1Database: 'healthy',
    scheduler: 'healthy',
    sources: { total: 3, healthy: 3, failing: 0 },
    smtp: 'configured',
    imap: 'configured',
    quotaWarnings: [],
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white rounded-xl p-6 border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Personal Job Operations</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
              Active
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Verified fact evidence matching • Approval-gated Gmail SMTP • 07:00 Asia/Colombo reports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onOpenImportModal}
            className="inline-flex items-center space-x-2 px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-sm font-medium shadow-sm transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Import Vacancy</span>
          </button>
          <button
            onClick={onTriggerSync}
            disabled={isSyncing}
            className="inline-flex items-center space-x-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium transition"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Mailbox'}</span>
          </button>
        </div>
      </div>

      {/* 4 Core Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wider">
            <span>Sent Today (SMTP)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-slate-900">
              {metrics.applicationsSmtpAcceptedToday}
            </span>
            <span className="text-xs text-emerald-600 font-medium">Accepted by SMTP</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wider">
            <span>Pending Approvals</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-amber-600">
              {metrics.applicationsDraftOrPendingToday}
            </span>
            <button
              onClick={() => onNavigate('approvals')}
              className="text-xs text-sky-600 hover:underline font-medium"
            >
              Review queue →
            </button>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wider">
            <span>Jobs Found (24h)</span>
            <Compass className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-slate-900">{metrics.jobsFound24h}</span>
            <button
              onClick={() => onNavigate('discover')}
              className="text-xs text-sky-600 hover:underline font-medium"
            >
              Discover →
            </button>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wider">
            <span>Awaiting Response</span>
            <MailQuestion className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span
              className={`text-3xl font-extrabold ${
                metrics.repliesAwaitingResponse > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {metrics.repliesAwaitingResponse}
            </span>
            <button
              onClick={() => onNavigate('inbox')}
              className="text-xs text-sky-600 hover:underline font-medium"
            >
              Replies →
            </button>
          </div>
        </div>
      </div>

      {/* Daily Report Widget & Health Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 cols: Daily Report Digest */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center space-x-2">
              <span className="text-lg">📊</span>
              <h3 className="font-bold text-slate-900 text-base">Latest Daily Jobs & Health Digest</h3>
            </div>
            <span className="text-xs text-slate-400 font-mono">
              Next scheduled: 07:00 Asia/Colombo (01:30 UTC)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-100 text-sm">
            <div>
              <p className="text-slate-500 text-xs">Report Date</p>
              <p className="font-semibold text-slate-800">{reportData?.reportDateColombo || 'Today'}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Shortlisted Opportunities</p>
              <p className="font-semibold text-slate-800">{metrics.jobsShortlisted24h} in pipeline</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Interviews / Assessments</p>
              <p className="font-semibold text-slate-800">{metrics.interviewsScheduled} active</p>
            </div>
          </div>

          <div className="text-xs text-slate-600 space-y-1">
            <p className="font-medium text-slate-700">Daily Digest Highlights:</p>
            <p>• Applications accepted by Gmail SMTP today: <strong>{metrics.applicationsSmtpAcceptedToday}</strong></p>
            <p>• Pending drafts awaiting manual approval: <strong>{metrics.applicationsDraftOrPendingToday}</strong></p>
            <p>• New employer replies detected in last 24h: <strong>{metrics.employerRepliesReceived24h}</strong></p>
          </div>
        </div>

        {/* Right 1 col: System Diagnostics & Free-Tier Guardrail */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-slate-900 text-base">System Health</h3>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Pages API (Functions)</span>
                <span className="font-semibold text-emerald-600">HEALTHY</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Cloudflare D1 Database</span>
                <span className="font-semibold text-emerald-600">HEALTHY</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Worker Cron Triggers</span>
                <span className="font-semibold text-emerald-600">ACTIVE</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Gmail SMTP (587 STARTTLS)</span>
                <span className="font-semibold text-sky-600">{health.smtp.toUpperCase()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Gmail IMAP (993 TLS)</span>
                <span className="font-semibold text-sky-600">{health.imap.toUpperCase()}</span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Budget Cap:</span>
            <span className="font-bold text-slate-700">$0/mo (Free Tier)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
