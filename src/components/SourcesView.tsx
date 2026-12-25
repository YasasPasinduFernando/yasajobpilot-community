import React, { useState } from 'react';
import {
  Radio,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Globe,
  Clock,
  ShieldCheck,
} from 'lucide-react';

export interface JobSource {
  id: string;
  name: string;
  type: 'rss' | 'api' | 'manual' | 'scraper_openclaw';
  url: string;
  fetch_frequency: string;
  enabled: boolean;
  status: 'healthy' | 'degraded' | 'idle' | 'disabled';
  last_fetched_at?: string;
  total_jobs_found: number;
  rate_limit_policy: string;
  notes?: string;
}

interface SourcesViewProps {
  sources?: JobSource[];
  onToggleSource?: (id: string, enabled: boolean) => Promise<void>;
  onTriggerSourceSync?: (id: string) => Promise<void>;
  isSyncing?: boolean;
}

const DEFAULT_SOURCES: JobSource[] = [
  {
    id: 'remoteok_feed',
    name: 'RemoteOK Developer RSS',
    type: 'rss',
    url: 'https://remoteok.com/remote-dev-jobs.rss',
    fetch_frequency: 'Every 6 hours',
    enabled: true,
    status: 'healthy',
    last_fetched_at: '2026-10-28T18:00:00Z',
    total_jobs_found: 142,
    rate_limit_policy: '1 req/hr, user-agent identified, respects cache-control',
    notes: 'Public RSS feed of verified remote tech positions',
  },
  {
    id: 'weworkremotely_feed',
    name: 'We Work Remotely Backend RSS',
    type: 'rss',
    url: 'https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss',
    fetch_frequency: 'Every 6 hours',
    enabled: true,
    status: 'healthy',
    last_fetched_at: '2026-10-28T18:00:00Z',
    total_jobs_found: 89,
    rate_limit_policy: '1 req/hr, conforms to robots.txt',
    notes: 'Primary backend & fullstack tech openings',
  },
  {
    id: 'sri_lanka_tech_directory',
    name: 'Sri Lanka Tech & Overseas Directory',
    type: 'api',
    url: 'https://api.example.com/sl-tech-jobs',
    fetch_frequency: 'Every 12 hours',
    enabled: true,
    status: 'idle',
    last_fetched_at: '2026-10-28T12:00:00Z',
    total_jobs_found: 34,
    rate_limit_policy: 'Read-only public JSON endpoints',
    notes: 'Curated Colombo & remote engineering listings',
  },
  {
    id: 'manual_vacancy_import',
    name: 'Direct URL / Vacancy Importer',
    type: 'manual',
    url: 'internal://import-url',
    fetch_frequency: 'On-demand by user',
    enabled: true,
    status: 'healthy',
    last_fetched_at: '2026-10-28T21:40:00Z',
    total_jobs_found: 12,
    rate_limit_policy: 'Client-directed, single user only',
    notes: 'Pasted job announcements, career portals, and company postings',
  },
];

export const SourcesView: React.FC<SourcesViewProps> = ({
  sources = DEFAULT_SOURCES,
  onToggleSource,
  onTriggerSourceSync,
  isSyncing = false,
}) => {
  const [sourceList, setSourceList] = useState<JobSource[]>(sources);
  const [activeSyncId, setActiveSyncId] = useState<string | null>(null);

  const handleToggle = async (id: string, currentState: boolean) => {
    const nextState = !currentState;
    setSourceList((prev) =>
      prev.map((s) => (s.id === id ? { ...s, enabled: nextState } : s))
    );
    if (onToggleSource) {
      await onToggleSource(id, nextState);
    }
  };

  const handleManualSync = async (id: string) => {
    setActiveSyncId(id);
    try {
      if (onTriggerSourceSync) {
        await onTriggerSourceSync(id);
      } else {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    } finally {
      setActiveSyncId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Job Sources & Ingestion</h2>
          <p className="text-sm text-slate-500">
            Compliant, bounded discovery feeds adhering to platform terms and rate limits
          </p>
        </div>

        <div className="flex items-center space-x-2 text-xs text-slate-500 bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-sm">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Zero Paid Scraping APIs • Respects robots.txt</span>
        </div>
      </div>

      {/* Compliance & Policy Banner */}
      <div className="bg-slate-900 text-slate-200 rounded-xl p-5 border border-slate-800 space-y-3">
        <div className="flex items-start space-x-3">
          <ShieldCheck className="w-5 h-5 text-emerald-400 mt-0.5 flex-shrink-0" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-white">Ingestion Boundary & Ethics Rules</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              YasaJobPilot adheres to strict platform ethics. We do <strong className="text-white">not</strong> run automated scraping, automated connection requests, or automated messaging on LinkedIn. Public RSS feeds and official employer listings are fetched on bounded schedules. If an employer site restricts access or uses anti-bot verification, use the <strong className="text-sky-300">Direct Vacancy Importer</strong> to manually paste the text.
            </p>
          </div>
        </div>
      </div>

      {/* Sources Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Radio className="w-4 h-4 text-sky-600" />
            <h3 className="text-sm font-bold text-slate-900">Configured Ingestion Endpoints</h3>
          </div>
          <span className="text-xs text-slate-500">
            {sourceList.filter((s) => s.enabled).length} of {sourceList.length} active
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Source Name</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Schedule</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Jobs Found</th>
                <th className="py-3 px-4">Rate Limiting</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sourceList.map((source) => {
                const isCurrentlySyncing = activeSyncId === source.id || (isSyncing && source.enabled);
                return (
                  <tr key={source.id} className="hover:bg-slate-50 transition">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{source.name}</div>
                      <div className="text-xs text-slate-400 font-mono truncate max-w-xs">
                        {source.url}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 capitalize">
                        {source.type}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      <div className="flex items-center space-x-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{source.fetch_frequency}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {source.status === 'healthy' ? (
                        <span className="inline-flex items-center space-x-1 text-xs text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Healthy</span>
                        </span>
                      ) : source.status === 'degraded' ? (
                        <span className="inline-flex items-center space-x-1 text-xs text-amber-700 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          <span>Degraded</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1 text-xs text-slate-500 font-medium">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>Idle</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-slate-800">
                      {source.total_jobs_found}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 max-w-xs truncate">
                      {source.rate_limit_policy}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          onClick={() => handleManualSync(source.id)}
                          disabled={isCurrentlySyncing || !source.enabled}
                          title="Trigger manual feed poll"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-sky-600 hover:bg-slate-100 disabled:opacity-40 transition"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isCurrentlySyncing ? 'animate-spin text-sky-600' : ''}`} />
                        </button>
                        <button
                          onClick={() => handleToggle(source.id, source.enabled)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition ${
                            source.enabled
                              ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                              : 'bg-white border-slate-300 text-slate-400 hover:text-slate-600'
                          }`}
                        >
                          {source.enabled ? 'Enabled' : 'Disabled'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Direct Ingestion Helper Note */}
      <div className="bg-sky-50 rounded-xl p-5 border border-sky-100 flex items-start space-x-4">
        <Globe className="w-6 h-6 text-sky-600 flex-shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-sky-950">Discovered a Job on LinkedIn or Company Careers Portal?</h4>
          <p className="text-xs text-sky-800 leading-relaxed">
            Rather than relying on brittle scrapers that risk account flags, copy the job posting text or URL and use the <strong>Import Vacancy</strong> button in the top navigation. YasaJobPilot will parse the requirements, run deterministic fact matching, and draft an ATS CV and cover letter for you immediately.
          </p>
        </div>
      </div>
    </div>
  );
};
