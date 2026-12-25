import React, { useState } from 'react';
import { Briefcase, Filter } from 'lucide-react';
import { Application, ApplicationStatus } from '../types';

interface ApplicationsViewProps {
  applications: (Application & { job_title?: string; job_employer?: string })[];
  onUpdateStatus: (applicationId: string, newStatus: ApplicationStatus, notes?: string) => Promise<void>;
}

export const ApplicationsView: React.FC<ApplicationsViewProps> = ({
  applications,
  onUpdateStatus,
}) => {
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');

  const filteredApps = applications.filter((app) => {
    if (selectedStatusFilter === 'all') return true;
    return app.status === selectedStatusFilter;
  });

  const statusOptions: ApplicationStatus[] = [
    'new',
    'shortlisted',
    'drafting',
    'ready_for_review',
    'approved',
    'applied',
    'response_received',
    'interview',
    'assessment',
    'offer',
    'rejected',
    'withdrawn',
    'closed',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Application Pipeline</h2>
          <p className="text-sm text-slate-500">
            Track status transitions from draft creation to SMTP dispatch and interviews
          </p>
        </div>

        <div className="flex items-center space-x-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-600 font-medium">Filter:</span>
          <select
            value={selectedStatusFilter}
            onChange={(e) => setSelectedStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
          >
            <option value="all">All Statuses ({applications.length})</option>
            <option value="applied">Applied ({applications.filter((a) => a.status === 'applied').length})</option>
            <option value="interview">Interview ({applications.filter((a) => a.status === 'interview').length})</option>
            <option value="response_received">Response Received ({applications.filter((a) => a.status === 'response_received').length})</option>
            <option value="offer">Offer ({applications.filter((a) => a.status === 'offer').length})</option>
            <option value="rejected">Rejected ({applications.filter((a) => a.status === 'rejected').length})</option>
          </select>
        </div>
      </div>

      {filteredApps.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200 p-8 space-y-2">
          <Briefcase className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-slate-600 font-medium text-sm">No applications in this category.</p>
          <p className="text-slate-400 text-xs">
            Prepare and execute approved applications to start tracking your pipeline.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Opportunity</th>
                  <th className="py-3 px-4">Application Route</th>
                  <th className="py-3 px-4">Current Status</th>
                  <th className="py-3 px-4">Applied Date</th>
                  <th className="py-3 px-4 text-right">Update Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApps.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/50 transition">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 text-sm">{app.job_title || 'Software Engineer'}</div>
                      <div className="text-slate-500 text-xs">{app.job_employer || 'Target Employer'}</div>
                    </td>

                    <td className="py-3.5 px-4 capitalize">
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                        {app.application_route}
                      </span>
                      {app.contact_email && (
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">{app.contact_email}</div>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                          app.status === 'applied'
                            ? 'bg-emerald-100 text-emerald-800'
                            : app.status === 'interview'
                            ? 'bg-sky-100 text-sky-800'
                            : app.status === 'offer'
                            ? 'bg-purple-100 text-purple-800'
                            : app.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {app.status.replace(/_/g, ' ')}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-slate-600">
                      {app.applied_at ? new Date(app.applied_at).toLocaleDateString('en-GB') : '—'}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <select
                        value={app.status}
                        onChange={(e) => onUpdateStatus(app.id, e.target.value as ApplicationStatus)}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-sky-500 cursor-pointer"
                      >
                        {statusOptions.map((st) => (
                          <option key={st} value={st}>
                            {st.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
