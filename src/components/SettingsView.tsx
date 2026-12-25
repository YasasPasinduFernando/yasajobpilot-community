import React, { useState } from 'react';
import {
  Mail,
  Clock,
  Download,
  AlertTriangle,
  Play,
  FileSpreadsheet,
  FileJson,
  Server,
  RefreshCw,
  Trash2,
} from 'lucide-react';

interface SettingsViewProps {
  onTestTransport: (transport: 'smtp' | 'imap') => Promise<{ success: boolean; message: string; details?: any }>;
  onSendTestNotification: () => Promise<{ success: boolean; message: string }>;
  onTriggerDailyReport: () => Promise<void>;
  onExportData: (format: 'json' | 'csv', entity?: 'jobs' | 'applications') => void;
  onClearTestData?: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onTestTransport,
  onSendTestNotification,
  onTriggerDailyReport,
  onExportData,
  onClearTestData,
}) => {
  const [testingTransport, setTestingTransport] = useState<'smtp' | 'imap' | null>(null);
  const [testingNotification, setTestingNotification] = useState<boolean>(false);
  const [runningReport, setRunningReport] = useState<boolean>(false);
  const [diagnosticLogs, setDiagnosticLogs] = useState<string[]>([]);
  const [showDangerModal, setShowDangerModal] = useState<boolean>(false);
  const [confirmText, setConfirmText] = useState<string>('');

  const appendLog = (msg: string) => {
    const ts = new Date().toLocaleTimeString();
    setDiagnosticLogs((prev) => [`[${ts}] ${msg}`, ...prev.slice(0, 49)]);
  };

  const handleTest = async (type: 'smtp' | 'imap') => {
    setTestingTransport(type);
    appendLog(`Testing ${type.toUpperCase()} transport connection over Cloudflare TCP socket...`);
    try {
      const res = await onTestTransport(type);
      if (res.success) {
        appendLog(`SUCCESS: ${res.message}`);
      } else {
        appendLog(`ERROR: ${res.message}`);
      }
    } catch (err: any) {
      appendLog(`EXCEPTION: ${err.message || String(err)}`);
    } finally {
      setTestingTransport(null);
    }
  };

  const handleTestNotification = async () => {
    setTestingNotification(true);
    appendLog('Sending test branded notification email to configured GMAIL_ADDRESS...');
    try {
      const res = await onSendTestNotification();
      if (res.success) {
        appendLog(`SUCCESS: ${res.message}`);
      } else {
        appendLog(`ERROR: ${res.message}`);
      }
    } catch (err: any) {
      appendLog(`EXCEPTION: ${err.message || String(err)}`);
    } finally {
      setTestingNotification(false);
    }
  };

  const handleRunReport = async () => {
    setRunningReport(true);
    appendLog('Triggering manual run of Daily Branded Job Report (07:00 Asia/Colombo generator)...');
    try {
      await onTriggerDailyReport();
      appendLog('SUCCESS: Daily report generated and saved to D1.');
    } catch (err: any) {
      appendLog(`ERROR: Failed to run daily report: ${err.message}`);
    } finally {
      setRunningReport(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Settings & Diagnostics</h2>
        <p className="text-sm text-slate-500">
          Verify runtime bindings, Gmail TCP sockets, cron triggers, and data backups
        </p>
      </div>

      {/* Grid: Gmail Diagnostics & Cloudflare Cron Health */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gmail Transport Section */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <Mail className="w-5 h-5 text-sky-600" />
            <h3 className="text-base font-bold text-slate-900">Gmail Transport Verification</h3>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Uses Cloudflare Workers TCP sockets (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[11px]">cloudflare:sockets</code>) for direct, zero-dependency SMTP (port 587 STARTTLS) and IMAP (port 993 TLS).
          </p>

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 font-medium">SMTP Endpoint:</span>
              <span className="font-mono text-slate-800">smtp.gmail.com:587 (STARTTLS)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 font-medium">IMAP Endpoint:</span>
              <span className="font-mono text-slate-800">imap.gmail.com:993 (TLS)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 font-medium">Credential Storage:</span>
              <span className="text-emerald-700 font-semibold">Cloudflare Runtime Secrets Only</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              onClick={() => handleTest('smtp')}
              disabled={testingTransport !== null}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-medium transition disabled:opacity-50"
            >
              <Play className={`w-3 h-3 ${testingTransport === 'smtp' ? 'animate-spin' : ''}`} />
              <span>Test SMTP (587)</span>
            </button>
            <button
              onClick={() => handleTest('imap')}
              disabled={testingTransport !== null}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-medium transition disabled:opacity-50"
            >
              <Play className={`w-3 h-3 ${testingTransport === 'imap' ? 'animate-spin' : ''}`} />
              <span>Test IMAP (993)</span>
            </button>
            <button
              onClick={handleTestNotification}
              disabled={testingNotification}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-medium shadow-sm transition disabled:opacity-50"
            >
              <Mail className={`w-3 h-3 ${testingNotification ? 'animate-spin' : ''}`} />
              <span>Send Test Notification</span>
            </button>
          </div>
        </div>

        {/* Cron Triggers & Dual Architecture */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <Clock className="w-5 h-5 text-indigo-600" />
            <h3 className="text-base font-bold text-slate-900">Background Cron Triggers</h3>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Separate standalone scheduled Worker (<code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[11px]">worker/wrangler.toml</code>) executes background schedules against the shared D1 database.
          </p>

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-2.5">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-semibold text-slate-800">Daily Branded Report</div>
                <div className="text-[11px] text-slate-500 font-mono">30 1 * * * UTC (07:00 Asia/Colombo)</div>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                Scheduled
              </span>
            </div>

            <div className="flex items-start justify-between pt-2 border-t border-slate-100">
              <div>
                <div className="font-semibold text-slate-800">Employer Reply Poll</div>
                <div className="text-[11px] text-slate-500 font-mono">*/15 * * * * (Every 15 min)</div>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                Scheduled
              </span>
            </div>
          </div>

          <div className="pt-1">
            <button
              onClick={handleRunReport}
              disabled={runningReport}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-medium transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningReport ? 'animate-spin' : ''}`} />
              <span>Trigger Daily Report Manually</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Diagnostic Logs Terminal */}
      <div className="bg-slate-950 text-slate-200 rounded-xl p-5 border border-slate-800 space-y-3 font-mono text-xs">
        <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-2">
          <div className="flex items-center space-x-2">
            <Server className="w-4 h-4 text-emerald-400" />
            <span className="font-semibold text-slate-300">Live Diagnostic Stream</span>
          </div>
          <button
            onClick={() => setDiagnosticLogs([])}
            className="text-[11px] text-slate-500 hover:text-slate-300"
          >
            Clear Log
          </button>
        </div>

        <div className="max-h-40 overflow-y-auto space-y-1 text-[11px] select-text">
          {diagnosticLogs.length === 0 ? (
            <div className="text-slate-600 italic">No diagnostic events executed yet. Click a test button above.</div>
          ) : (
            diagnosticLogs.map((log, idx) => (
              <div key={idx} className="leading-relaxed">
                {log}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Export & Data Ownership */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
          <Download className="w-5 h-5 text-slate-700" />
          <h3 className="text-base font-bold text-slate-900">Data Ownership & Full Backup</h3>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Your profile, matched jobs, application history, and approval records belong entirely to you. Export complete data anytime without lock-in.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            onClick={() => onExportData('json')}
            className="inline-flex items-center space-x-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition"
          >
            <FileJson className="w-4 h-4 text-amber-600" />
            <span>Export Complete JSON Backup</span>
          </button>
          <button
            onClick={() => onExportData('csv', 'applications')}
            className="inline-flex items-center space-x-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Export Applications (CSV)</span>
          </button>
          <button
            onClick={() => onExportData('csv', 'jobs')}
            className="inline-flex items-center space-x-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-sky-600" />
            <span>Export Saved Jobs (CSV)</span>
          </button>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="bg-red-50 rounded-xl border border-red-200 p-6 space-y-3">
        <div className="flex items-center space-x-2 text-red-900">
          <AlertTriangle className="w-5 h-5 text-red-600" />
          <h3 className="text-base font-bold">Danger Zone</h3>
        </div>

        <p className="text-xs text-red-800 leading-relaxed">
          Reset temporary demo jobs or test applications. This action does not touch your confirmed career profile facts.
        </p>

        <div>
          <button
            onClick={() => setShowDangerModal(true)}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold shadow-sm transition"
          >
            <Trash2 className="w-4 h-4" />
            <span>Reset Demo & Test Data</span>
          </button>
        </div>
      </div>

      {/* Modal confirmation */}
      {showDangerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Confirm Reset</h3>
            <p className="text-xs text-slate-600">
              Type <strong className="text-red-600 font-mono">RESET</strong> to clear test applications and non-saved jobs.
            </p>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="RESET"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
            />
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                onClick={() => {
                  setShowDangerModal(false);
                  setConfirmText('');
                }}
                className="px-3 py-1.5 text-xs text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (confirmText === 'RESET') {
                    if (onClearTestData) await onClearTestData();
                    setShowDangerModal(false);
                    setConfirmText('');
                    appendLog('Reset completed.');
                  }
                }}
                disabled={confirmText !== 'RESET'}
                className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
