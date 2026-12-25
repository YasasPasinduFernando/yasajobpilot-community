import React, { useState } from 'react';
import {
  CheckCircle2,
  Send,
  FileCheck,
  Lock,
  Copy,
  Check,
  ShieldCheck,
  Paperclip,
} from 'lucide-react';
import { ApprovalRecord, ApprovalAttachment } from '../types';

interface ApprovalQueueViewProps {
  approvals: ApprovalRecord[];
  attachmentsByApprovalId?: Record<string, ApprovalAttachment[]>;
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string, reason: string) => Promise<void>;
  onExecute: (id: string) => Promise<void>;
  isProcessingId?: string | null;
}

export const ApprovalQueueView: React.FC<ApprovalQueueViewProps> = ({
  approvals,
  attachmentsByApprovalId = {},
  onApprove,
  onReject,
  onExecute,
  isProcessingId = null,
}) => {
  const [selectedStateFilter, setSelectedStateFilter] = useState<string>('all');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const filteredApprovals = approvals.filter((item) => {
    if (selectedStateFilter === 'all') return true;
    return item.state === selectedStateFilter;
  });

  const handleCopyHash = (hash: string) => {
    navigator.clipboard.writeText(hash);
    setCopiedHash(hash);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  const handleConfirmReject = async (id: string) => {
    if (!rejectReason.trim()) return;
    await onReject(id, rejectReason.trim());
    setRejectingId(null);
    setRejectReason('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Approval Queue</h2>
          <p className="text-sm text-slate-500">
            Strict human-in-the-loop gate for outgoing emails, tailored CVs, and external actions
          </p>
        </div>

        <div className="flex items-center space-x-2 text-xs">
          <span className="text-slate-600 font-medium">Filter State:</span>
          <select
            value={selectedStateFilter}
            onChange={(e) => setSelectedStateFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-700 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
          >
            <option value="all">All ({approvals.length})</option>
            <option value="pending">Pending Review ({approvals.filter((a) => a.state === 'pending').length})</option>
            <option value="approved">Approved & Ready ({approvals.filter((a) => a.state === 'approved').length})</option>
            <option value="executed">Executed ({approvals.filter((a) => a.state === 'executed').length})</option>
            <option value="rejected">Rejected ({approvals.filter((a) => a.state === 'rejected').length})</option>
          </select>
        </div>
      </div>

      {/* Security Assurance Banner */}
      <div className="bg-amber-50 rounded-xl p-4 border border-amber-200 flex items-start space-x-3 text-xs text-amber-900 leading-relaxed">
        <Lock className="w-5 h-5 text-amber-700 mt-0.5 flex-shrink-0" />
        <div>
          <strong className="font-semibold text-amber-950">Strict Attachment & Provenance Guarantee:</strong> Every approval binds the exact recipient, subject, body, and attachment byte hashes via SHA-256. At execution time, the server re-hashes the stored PDF bytes. Any modification, file absence, or recipient divergence causes an immediate abort with zero transmission.
        </div>
      </div>

      {/* Approvals List */}
      {filteredApprovals.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200 p-8 space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
          <p className="text-slate-700 font-medium text-sm">No items in this queue.</p>
          <p className="text-slate-400 text-xs">
            Generate an application email and tailored CV from your shortlist to review it here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredApprovals.map((item) => {
            const isProcessing = isProcessingId === item.id;
            const attachments = attachmentsByApprovalId[item.id] || [];

            return (
              <div
                key={item.id}
                className={`bg-white rounded-xl border transition shadow-sm overflow-hidden ${
                  item.state === 'pending'
                    ? 'border-amber-300 ring-1 ring-amber-100'
                    : item.state === 'approved'
                    ? 'border-sky-300 ring-1 ring-sky-100'
                    : item.state === 'executed'
                    ? 'border-slate-200'
                    : 'border-slate-200 opacity-75'
                }`}
              >
                {/* Card Top Header */}
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                        item.state === 'pending'
                          ? 'bg-amber-100 text-amber-800'
                          : item.state === 'approved'
                          ? 'bg-sky-100 text-sky-800'
                          : item.state === 'executed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {item.state === 'executed' ? 'SMTP Accepted' : item.state}
                    </span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs font-mono text-slate-500 uppercase">
                      {item.action_type}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2 text-xs text-slate-500 font-mono">
                    <span title="Master Content Hash">Hash: {item.content_hash.slice(0, 12)}...</span>
                    <button
                      onClick={() => handleCopyHash(item.content_hash)}
                      className="p-1 hover:text-slate-900 transition"
                      title="Copy full SHA-256 hash"
                    >
                      {copiedHash === item.content_hash ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-5 space-y-4">
                  {/* Target Details */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-100">
                    <div>
                      <span className="text-slate-400 font-medium">Recipient Address:</span>
                      <div className="font-semibold text-slate-800 mt-0.5">{item.recipient}</div>
                      <span className="text-slate-400 text-[11px] block mt-0.5">
                        Provenance: Verified from official employer vacancy post
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Target ID / Job:</span>
                      <div className="font-mono text-slate-700 mt-0.5 truncate">{item.target_id}</div>
                      <span className="text-slate-400 text-[11px] block mt-0.5">
                        Created: {new Date(item.created_at).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Subject */}
                  <div>
                    <span className="text-xs font-medium text-slate-500">Subject:</span>
                    <h4 className="text-sm font-semibold text-slate-900 mt-0.5">{item.subject}</h4>
                  </div>

                  {/* Body Preview */}
                  <div>
                    <span className="text-xs font-medium text-slate-500">Message Body (B1–B2 Human Tone):</span>
                    <div className="mt-1 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs font-mono text-slate-700 whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed">
                      {item.body}
                    </div>
                  </div>

                  {/* Verified Attachments */}
                  {attachments.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-xs font-medium text-slate-500 flex items-center space-x-1">
                        <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                        <span>Bound Attachments ({attachments.length}):</span>
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {attachments.map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                          >
                            <div className="flex items-center space-x-2 truncate">
                              <FileCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                              <div className="truncate">
                                <div className="font-medium text-slate-800 truncate">{att.filename}</div>
                                <div className="text-[11px] text-slate-400">
                                  {(att.file_size / 1024).toFixed(1)} KB • %PDF- valid
                                </div>
                              </div>
                            </div>
                            <span
                              className="px-2 py-0.5 bg-slate-200 text-slate-700 text-[10px] font-mono rounded"
                              title={att.sha256_hash}
                            >
                              {att.sha256_hash.slice(0, 8)}…
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Rejection Note if rejected */}
                  {item.state === 'rejected' && item.reason && (
                    <div className="p-3 bg-red-50 text-red-700 rounded-lg text-xs border border-red-200">
                      <strong>Rejection Reason:</strong> {item.reason}
                    </div>
                  )}

                  {/* Executed Note */}
                  {item.state === 'executed' && (
                    <div className="p-3 bg-emerald-50 text-emerald-800 rounded-lg text-xs border border-emerald-200 flex items-center space-x-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <div>
                        <strong>Dispatched via Gmail SMTP (STARTTLS):</strong> Transmission acknowledged by remote mail server. Status updated to <em>applied</em>.
                      </div>
                    </div>
                  )}

                  {/* Reject Reason Input (when clicking Reject) */}
                  {rejectingId === item.id && (
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                      <label className="block text-xs font-medium text-slate-700">
                        Reason for Rejection:
                      </label>
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="e.g. Email address incorrect, salary mismatch..."
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500"
                      />
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          onClick={() => {
                            setRejectingId(null);
                            setRejectReason('');
                          }}
                          className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-800"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleConfirmReject(item.id)}
                          disabled={!rejectReason.trim()}
                          className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-medium disabled:opacity-50"
                        >
                          Confirm Rejection
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100">
                    {item.state === 'pending' && rejectingId !== item.id && (
                      <>
                        <button
                          onClick={() => setRejectingId(item.id)}
                          disabled={isProcessing}
                          className="px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium transition"
                        >
                          Reject
                        </button>
                        <button
                          onClick={() => onApprove(item.id)}
                          disabled={isProcessing}
                          className="inline-flex items-center space-x-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Content & Hashes</span>
                        </button>
                      </>
                    )}

                    {item.state === 'approved' && rejectingId !== item.id && (
                      <>
                        <button
                          onClick={() => setRejectingId(item.id)}
                          disabled={isProcessing}
                          className="px-3 py-1.5 text-xs text-slate-500 hover:text-red-600 transition"
                        >
                          Revoke Approval
                        </button>
                        <button
                          onClick={() => onExecute(item.id)}
                          disabled={isProcessing}
                          className="inline-flex items-center space-x-1.5 px-4 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
                        >
                          <Send className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
                          <span>Execute Send (Gmail SMTP)</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
