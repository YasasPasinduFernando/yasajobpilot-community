import React, { useState } from 'react';
import {
  Mail,
  MailQuestion,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { EmployerReplyRecord } from '../types';

interface InboxRepliesViewProps {
  replies: EmployerReplyRecord[];
  onSyncReplies: () => Promise<void>;
  onQueueSuggestedReply: (replyId: string, suggestedText: string) => Promise<void>;
  isSyncing?: boolean;
}

export const InboxRepliesView: React.FC<InboxRepliesViewProps> = ({
  replies,
  onSyncReplies,
  onQueueSuggestedReply,
  isSyncing = false,
}) => {
  const [selectedReply, setSelectedReply] = useState<EmployerReplyRecord | null>(null);
  const [editedReplyText, setEditedReplyText] = useState<string>('');
  const [isQueueing, setIsQueueing] = useState<boolean>(false);

  const handleSelectReply = (reply: EmployerReplyRecord) => {
    setSelectedReply(reply);
    // Standard template for suggested reply draft in natural B1-B2 tone
    const defaultDraft =
      `Dear Hiring Team,\n\n` +
      `Thank you very much for your response regarding the engineering position. ` +
      `I appreciate you considering my application.\n\n` +
      `I am pleased to confirm my availability for an introductory call. Please let me know what dates and times suit your calendar best.\n\n` +
      `Best regards,\nAlex Perera`;
    setEditedReplyText(defaultDraft);
  };

  const handleQueueReply = async (replyId: string) => {
    if (!editedReplyText.trim()) return;
    setIsQueueing(true);
    try {
      await onQueueSuggestedReply(replyId, editedReplyText.trim());
      setSelectedReply(null);
    } finally {
      setIsQueueing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Employer Replies</h2>
          <p className="text-sm text-slate-500">
            Inbound responses correlated to sent applications via IMAP polling
          </p>
        </div>

        <button
          onClick={onSyncReplies}
          disabled={isSyncing}
          className="inline-flex items-center space-x-2 px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-sm font-medium shadow-sm transition disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>Sync Inbox Now</span>
        </button>
      </div>

      {/* Safety Notice */}
      <div className="bg-sky-50 rounded-xl p-4 border border-sky-100 flex items-start space-x-3 text-xs text-sky-900 leading-relaxed">
        <Sparkles className="w-5 h-5 text-sky-600 mt-0.5 flex-shrink-0" />
        <div>
          <strong className="font-semibold text-sky-950">Draft-Only Suggested Replies:</strong> Inbound employer replies generate proposed follow-up drafts for your convenience, but <strong className="underline">no response is ever sent automatically</strong>. Any suggested follow-up must be reviewed, sent to the Approval Queue, and explicitly executed by you.
        </div>
      </div>

      {/* Replies Grid */}
      {replies.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200 p-8 space-y-2">
          <MailQuestion className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-slate-700 font-medium text-sm">No inbound employer replies recorded yet.</p>
          <p className="text-slate-400 text-xs">
            The background worker checks Gmail IMAP (port 993) every 15 minutes. Click "Sync Inbox Now" to poll immediately.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* List Column */}
          <div className="lg:col-span-1 space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Received Threads ({replies.length})
            </h3>
            <div className="space-y-2">
              {replies.map((reply) => {
                const isSelected = selectedReply?.id === reply.id;
                return (
                  <div
                    key={reply.id}
                    onClick={() => handleSelectReply(reply)}
                    className={`p-3 rounded-xl border cursor-pointer transition ${
                      isSelected
                        ? 'bg-sky-50 border-sky-300 shadow-sm'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-800 truncate max-w-[160px]">
                        {reply.sender}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(reply.received_at).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="text-xs font-medium text-slate-900 truncate mb-1">
                      {reply.subject}
                    </div>

                    <div className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                      {reply.preview_snippet || 'No preview snippet available.'}
                    </div>

                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="text-emerald-700 font-medium">
                        {(reply.match_confidence * 100).toFixed(0)}% Match
                      </span>
                      <span className="capitalize text-slate-400 font-mono">
                        {reply.reply_state.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detail & Draft Column */}
          <div className="lg:col-span-2">
            {selectedReply ? (
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
                {/* Header */}
                <div className="border-b border-slate-200 pb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-sky-100 text-sky-800">
                      Thread Matched
                    </span>
                    <span className="text-xs text-slate-400">
                      {new Date(selectedReply.received_at).toLocaleString()}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 mt-2">
                    {selectedReply.subject}
                  </h3>
                  <div className="text-xs text-slate-600 mt-1">
                    From: <span className="font-semibold">{selectedReply.sender}</span> ({selectedReply.sender_domain})
                  </div>
                </div>

                {/* Match Information */}
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 text-xs space-y-1">
                  <div className="text-slate-500 font-medium">Correlation Reason:</div>
                  <div className="text-slate-700 font-mono text-[11px]">
                    {selectedReply.match_reason || 'Matched by email address and thread headers'}
                  </div>
                </div>

                {/* Inbound Snippet */}
                <div>
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Message Snippet
                  </h4>
                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-800 leading-relaxed font-mono whitespace-pre-wrap">
                    {selectedReply.preview_snippet}
                  </div>
                </div>

                {/* Suggested Follow-up Draft */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                      <span>Suggested Follow-up Response (Human Tone)</span>
                    </h4>
                    <span className="text-[11px] text-slate-400">Draft Only • Unsent</span>
                  </div>

                  <textarea
                    rows={6}
                    value={editedReplyText}
                    onChange={(e) => setEditedReplyText(e.target.value)}
                    className="w-full p-3 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs text-slate-400">
                      Submitting will add this message to the <strong>Approval Queue</strong>.
                    </span>
                    <button
                      onClick={() => handleQueueReply(selectedReply.id)}
                      disabled={isQueueing || !editedReplyText.trim()}
                      className="inline-flex items-center space-x-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Queue for Outgoing Approval</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center p-8 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center">
                <Mail className="w-8 h-8 text-slate-300 mb-2" />
                <p className="text-sm font-medium text-slate-600">Select an employer reply</p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Click any thread on the left to read the snippet and review the suggested follow-up response.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
