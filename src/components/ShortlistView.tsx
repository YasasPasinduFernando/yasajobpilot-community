import React from 'react';
import { Bookmark, FileText, ExternalLink, ArrowRight } from 'lucide-react';
import { Job } from '../types';

interface ShortlistViewProps {
  jobs: Job[];
  onRemoveShortlist: (jobId: string) => Promise<void>;
  onGenerateDocuments: (job: Job) => void;
  onNavigate: (tab: any) => void;
}

export const ShortlistView: React.FC<ShortlistViewProps> = ({
  jobs,
  onRemoveShortlist,
  onGenerateDocuments,
  onNavigate,
}) => {
  const shortlistedJobs = jobs.filter((j) => (j as any).isShortlisted);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Saved Shortlist</h2>
          <p className="text-sm text-slate-500">
            {shortlistedJobs.length} opportunities selected for tailored applications
          </p>
        </div>
      </div>

      {shortlistedJobs.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200 p-8 space-y-3">
          <Bookmark className="w-8 h-8 text-slate-300 mx-auto" />
          <h3 className="text-slate-800 font-semibold text-base">Your shortlist is empty</h3>
          <p className="text-slate-500 text-xs max-w-sm mx-auto">
            Browse discovered opportunities and click the bookmark icon to save jobs you want to apply for.
          </p>
          <button
            onClick={() => onNavigate('discover')}
            className="inline-flex items-center space-x-1 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
          >
            <span>Discover Opportunities</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {shortlistedJobs.map((job) => (
            <div
              key={job.id}
              className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-base text-slate-900">{job.title}</span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {(job as any).score || 85}% Fit
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {job.employer} • {job.location || 'Remote'} • Route: {job.application_route}
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <a
                  href={job.canonical_url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg text-xs"
                  title="Open original listing"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>

                <button
                  onClick={() => onRemoveShortlist(job.id)}
                  className="px-3 py-1.5 border border-slate-200 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-medium transition"
                >
                  Remove
                </button>

                <button
                  onClick={() => onGenerateDocuments(job)}
                  className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Prepare Drafts</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
