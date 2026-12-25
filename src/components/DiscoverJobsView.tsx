import React, { useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  FileText,
  PlusCircle,
  Search,
  X,
} from 'lucide-react';
import { Job } from '../types';

interface DiscoverJobsViewProps {
  jobs: Job[];
  onImportUrl: (data: { url: string; title?: string; employer?: string; location?: string }) => Promise<void>;
  onToggleShortlist: (jobId: string, currentShortlisted: boolean) => Promise<void>;
  onGenerateDocuments: (job: Job) => void;
  isLoading: boolean;
}

export const DiscoverJobsView: React.FC<DiscoverJobsViewProps> = ({
  jobs,
  onImportUrl,
  onToggleShortlist,
  onGenerateDocuments,
  isLoading,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [minScore, setMinScore] = useState(0);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importUrlInput, setImportUrlInput] = useState('');
  const [importTitleInput, setImportTitleInput] = useState('');
  const [importEmployerInput, setImportEmployerInput] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const [selectedJob, setSelectedJob] = useState<Job | null>(null);

  // Filter jobs locally
  const filteredJobs = jobs.filter((job) => {
    const matchesSearch =
      job.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      job.employer.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (job.location || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesRemote = !remoteOnly || job.work_arrangement === 'remote';
    const matchesScore = (job as any).score === undefined || (job as any).score >= minScore;

    return matchesSearch && matchesRemote && matchesScore;
  });

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importUrlInput) return;

    setIsImporting(true);
    setImportError(null);
    try {
      await onImportUrl({
        url: importUrlInput,
        title: importTitleInput || undefined,
        employer: importEmployerInput || undefined,
      });
      setImportModalOpen(false);
      setImportUrlInput('');
      setImportTitleInput('');
      setImportEmployerInput('');
    } catch (err) {
      setImportError((err as Error).message);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Discover Opportunities</h2>
          <p className="text-sm text-slate-500">
            Vacancies evaluated against your verified profile evidence
          </p>
        </div>
        <button
          onClick={() => setImportModalOpen(true)}
          className="inline-flex items-center space-x-2 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-sm font-medium shadow-sm transition"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Import Job URL</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center gap-4 text-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by role, company, or skills..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center space-x-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={remoteOnly}
              onChange={(e) => setRemoteOnly(e.target.checked)}
              className="rounded text-sky-600 focus:ring-sky-500"
            />
            <span className="text-slate-700">Remote only</span>
          </label>

          <div className="flex items-center space-x-2">
            <span className="text-slate-600 text-xs">Min Score: {minScore}%</span>
            <input
              type="range"
              min="0"
              max="90"
              step="10"
              value={minScore}
              onChange={(e) => setMinScore(parseInt(e.target.value, 10))}
              className="w-24 accent-sky-600"
            />
          </div>
        </div>
      </div>

      {/* Jobs List */}
      {isLoading ? (
        <div className="text-center py-12 text-slate-500 text-sm">Loading opportunities...</div>
      ) : filteredJobs.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200 p-8 space-y-3">
          <p className="text-slate-600 font-medium">No job vacancies match your filter.</p>
          <p className="text-slate-400 text-xs">Try importing a new vacancy URL or resetting your filters.</p>
          <button
            onClick={() => {
              setSearchTerm('');
              setRemoteOnly(false);
              setMinScore(0);
            }}
            className="px-3 py-1.5 text-xs text-sky-600 hover:underline"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredJobs.map((job) => {
            const score = (job as any).score !== undefined ? (job as any).score : 75;
            const isShortlisted = (job as any).isShortlisted;

            let scoreColor = 'bg-slate-100 text-slate-700';
            if (score >= 80) scoreColor = 'bg-emerald-100 text-emerald-800 border-emerald-300';
            else if (score >= 65) scoreColor = 'bg-sky-100 text-sky-800 border-sky-300';
            else if (score >= 50) scoreColor = 'bg-amber-100 text-amber-800 border-amber-300';

            return (
              <div
                key={job.id}
                className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:border-slate-300 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${scoreColor}`}>
                      {score}% Fit
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600 capitalize">
                      {job.work_arrangement}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600">
                      Route: {job.application_route}
                    </span>
                  </div>

                  <div>
                    <h3
                      onClick={() => setSelectedJob(job)}
                      className="font-bold text-base text-slate-900 hover:text-sky-600 cursor-pointer transition truncate"
                    >
                      {job.title}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      {job.employer} • {job.location || 'Remote'}
                    </p>
                  </div>

                  {job.skills && job.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {job.skills.slice(0, 5).map((s, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 bg-slate-50 border border-slate-200 text-slate-600 rounded text-[11px]"
                        >
                          {s}
                        </span>
                      ))}
                      {job.skills.length > 5 && (
                        <span className="text-[11px] text-slate-400">+{job.skills.length - 5} more</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                  <button
                    onClick={() => onToggleShortlist(job.id, isShortlisted)}
                    className={`p-2 rounded-lg border text-sm transition ${
                      isShortlisted
                        ? 'bg-amber-50 border-amber-300 text-amber-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                    title={isShortlisted ? 'Remove from shortlist' : 'Add to shortlist'}
                  >
                    {isShortlisted ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                  </button>

                  <button
                    onClick={() => setSelectedJob(job)}
                    className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium transition"
                  >
                    Details
                  </button>

                  <button
                    onClick={() => onGenerateDocuments(job)}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-medium shadow-sm transition"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Tailor Drafts</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Import Modal */}
      {importModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-lg text-slate-900">Import Vacancy URL</h3>
              <button
                onClick={() => setImportModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {importError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                {importError}
              </div>
            )}

            <form onSubmit={handleImportSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vacancy URL *
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://company.com/careers/backend-engineer"
                  value={importUrlInput}
                  onChange={(e) => setImportUrlInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Job Title (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Senior Java Engineer"
                    value={importTitleInput}
                    onChange={(e) => setImportTitleInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Employer (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Sysco LABS"
                    value={importEmployerInput}
                    onChange={(e) => setImportEmployerInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-sm rounded-lg hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isImporting}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white text-sm rounded-lg font-medium shadow-sm transition flex items-center space-x-2"
                >
                  {isImporting ? <span>Importing & Scoring...</span> : <span>Import Vacancy</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedJob && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-xl text-slate-900">{selectedJob.title}</h3>
                <p className="text-sm text-slate-500 font-medium mt-0.5">
                  {selectedJob.employer} • {selectedJob.location || 'Remote'}
                </p>
              </div>
              <button
                onClick={() => setSelectedJob(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Score Component Breakdown */}
            {(selectedJob as any).component_scores && (
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Transparent Fit Breakdown ({(selectedJob as any).score} / 100)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2 bg-white rounded border border-slate-200">
                    <span className="text-slate-500 block">Skills (35%)</span>
                    <span className="font-bold text-slate-800">
                      {(selectedJob as any).component_scores.skills} / 35
                    </span>
                  </div>
                  <div className="p-2 bg-white rounded border border-slate-200">
                    <span className="text-slate-500 block">Experience (20%)</span>
                    <span className="font-bold text-slate-800">
                      {(selectedJob as any).component_scores.experience} / 20
                    </span>
                  </div>
                  <div className="p-2 bg-white rounded border border-slate-200">
                    <span className="text-slate-500 block">Title (15%)</span>
                    <span className="font-bold text-slate-800">
                      {(selectedJob as any).component_scores.titleAlignment} / 15
                    </span>
                  </div>
                  <div className="p-2 bg-white rounded border border-slate-200">
                    <span className="text-slate-500 block">Route (5%)</span>
                    <span className="font-bold text-slate-800">
                      {(selectedJob as any).component_scores.routeConfidence} / 5
                    </span>
                  </div>
                </div>

                {(selectedJob as any).reasons && (selectedJob as any).reasons.length > 0 && (
                  <div className="pt-2 text-xs text-slate-600 space-y-1">
                    <p className="font-semibold text-slate-700">Scoring Analysis Reasons:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {(selectedJob as any).reasons.map((r: string, idx: number) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Official Link */}
            <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
              <a
                href={selectedJob.canonical_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center space-x-1 text-sky-600 hover:underline font-medium"
              >
                <span>Open Official Vacancy Listing</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <button
                onClick={() => {
                  const jobToGenerate = selectedJob;
                  setSelectedJob(null);
                  onGenerateDocuments(jobToGenerate);
                }}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
              >
                Tailor CV & Application
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
