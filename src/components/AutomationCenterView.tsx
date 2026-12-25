import React, { useState, useEffect } from 'react';
import {
  Bot,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  Terminal,
  Cpu,
  Sliders,
  Globe,
  Radio,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { AutomationPolicySettings, DEFAULT_AUTOMATION_POLICY, ApplicationMode } from '../types/automation';
import { N8nIntegrationStatus, OpenClawIntegrationStatus, OpenClawTask, BridgeStatus } from '../types/integration';

export const AutomationCenterView: React.FC = () => {
  const [policy, setPolicy] = useState<AutomationPolicySettings>(DEFAULT_AUTOMATION_POLICY);
  const [discoveryRunning, setDiscoveryRunning] = useState<boolean>(false);
  const [discoveryStats, setDiscoveryStats] = useState<{
    itemsFound: number;
    itemsImported: number;
    itemsUpdated: number;
    duplicatesSkipped: number;
    timestamp: string;
  } | null>(null);

  // Workstation Bridge state
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus | null>(null);
  const [refreshingBridge, setRefreshingBridge] = useState<boolean>(false);

  // n8n state
  const [n8nStatus, setN8nStatus] = useState<N8nIntegrationStatus | null>(null);
  const [testingN8n, setTestingN8n] = useState<boolean>(false);
  const [triggeringN8n, setTriggeringN8n] = useState<boolean>(false);

  // OpenClaw state
  const [openClawStatus, setOpenClawStatus] = useState<OpenClawIntegrationStatus | null>(null);
  const [testingOpenClaw, setTestingOpenClaw] = useState<boolean>(false);
  const [tasks, setTasks] = useState<OpenClawTask[]>([]);

  // Consent modal state
  const [showConsentModal, setShowConsentModal] = useState<boolean>(false);
  const [consentCheck, setConsentCheck] = useState<boolean>(false);

  // Status banner / message
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    loadPolicy();
    checkIntegrations();
  }, []);

  const loadPolicy = async () => {
    try {
      const res = await fetch('/api/v1/automation/settings');
      if (res.ok) {
        const json = (await res.json()) as { success: boolean; data: AutomationPolicySettings };
        if (json.success && json.data) {
          setPolicy(json.data);
        }
      }
    } catch (err) {
      console.error('Failed to load automation policy', err);
    }
  };

  const checkIntegrations = async () => {
    try {
      const [bridgeRes, n8nRes, clawRes, clawTasksRes] = await Promise.allSettled([
        fetch('/api/v1/bridge/status'),
        fetch('/api/v1/integrations/n8n/status'),
        fetch('/api/v1/integrations/openclaw/status'),
        fetch('/api/v1/integrations/openclaw/task'),
      ]);

      if (bridgeRes.status === 'fulfilled' && bridgeRes.value.ok) {
        const json = (await bridgeRes.value.json()) as any;
        setBridgeStatus(json.data || null);
      }
      if (n8nRes.status === 'fulfilled' && n8nRes.value.ok) {
        const json = (await n8nRes.value.json()) as any;
        setN8nStatus(json.data || json);
      }
      if (clawRes.status === 'fulfilled' && clawRes.value.ok) {
        const json = (await clawRes.value.json()) as any;
        setOpenClawStatus(json.data || json);
      }
      if (clawTasksRes.status === 'fulfilled' && clawTasksRes.value.ok) {
        const data = (await clawTasksRes.value.json()) as { success: boolean; tasks: OpenClawTask[] };
        if (data.success && data.tasks) {
          setTasks(data.tasks);
        }
      }
    } catch (err) {
      console.error('Integration probe failed', err);
    }
  };

  const handleSavePolicy = async (updatedPolicy: AutomationPolicySettings) => {
    setMessage(null);
    try {
      const res = await fetch('/api/v1/automation/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedPolicy),
      });
      const data = (await res.json()) as { success: boolean; data: AutomationPolicySettings; error?: { message: string } };
      if (res.ok && data.success) {
        setPolicy(data.data);
        setMessage({ type: 'success', text: 'Automation policy updated successfully.' });
      } else {
        setMessage({ type: 'error', text: data.error?.message || 'Failed to save policy.' });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Network error saving policy.' });
    }
  };

  const handleSelectMode = (mode: ApplicationMode) => {
    if (mode === 'auto_apply' && !policy.autoApplyExplicitConsentConfirmed) {
      setShowConsentModal(true);
      return;
    }
    const updated = { ...policy, mode };
    setPolicy(updated);
    handleSavePolicy(updated);
  };

  const handleConfirmAutoApplyConsent = () => {
    setShowConsentModal(false);
    const updated: AutomationPolicySettings = {
      ...policy,
      mode: 'auto_apply',
      autoApplyExplicitConsentConfirmed: true,
    };
    setPolicy(updated);
    handleSavePolicy(updated);
  };

  const handleRunDiscovery = async () => {
    setDiscoveryRunning(true);
    setMessage(null);
    try {
      const res = await fetch('/api/v1/jobs/discover', { method: 'POST' });
      const data = (await res.json()) as {
        success: boolean;
        totalFound: number;
        totalImported: number;
        totalUpdated: number;
        totalDuplicatesSkipped: number;
        error?: { message: string };
      };
      if (res.ok && data.success) {
        setDiscoveryStats({
          itemsFound: data.totalFound,
          itemsImported: data.totalImported,
          itemsUpdated: data.totalUpdated,
          duplicatesSkipped: data.totalDuplicatesSkipped,
          timestamp: new Date().toLocaleTimeString(),
        });
        setMessage({
          type: 'success',
          text: `Discovery completed: ${data.totalFound} vacancies checked, ${data.totalImported} new jobs imported, ${data.totalDuplicatesSkipped} duplicates skipped.`,
        });
      } else {
        setMessage({ type: 'error', text: data.error?.message || 'Job discovery run failed.' });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Discovery network error.' });
    } finally {
      setDiscoveryRunning(false);
    }
  };

  const handleTestN8n = async () => {
    setTestingN8n(true);
    try {
      const res = await fetch('/api/v1/integrations/n8n/status');
      const data = (await res.json()) as N8nIntegrationStatus;
      setN8nStatus(data);
    } catch {
      setN8nStatus({
        configured: true,
        status: 'offline',
        endpoint: 'http://127.0.0.1:5678',
        errorMessage: 'Failed to reach local n8n service.',
        setupInstructions: 'Run: npx n8n in your terminal to start.',
      });
    } finally {
      setTestingN8n(false);
    }
  };

  const handleTriggerN8n = async () => {
    setTriggeringN8n(true);
    setMessage(null);
    try {
      const res = await fetch('/api/v1/integrations/n8n/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskType: 'discovery_sync' }),
      });
      const data = (await res.json()) as { success: boolean; taskId?: string; error?: { message: string }; n8nResponse?: string };
      if (res.ok && data.success) {
        setMessage({ type: 'success', text: `n8n webhook triggered (Task ID: ${data.taskId}).` });
      } else {
        setMessage({
          type: 'error',
          text: data.error?.message || data.n8nResponse || 'Local n8n webhook offline or unreachable.',
        });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to dispatch n8n trigger.' });
    } finally {
      setTriggeringN8n(false);
    }
  };

  const handleTestOpenClaw = async () => {
    setTestingOpenClaw(true);
    try {
      const res = await fetch('/api/v1/integrations/openclaw/status');
      const data = (await res.json()) as OpenClawIntegrationStatus;
      setOpenClawStatus(data);
    } catch {
      setOpenClawStatus({
        configured: true,
        status: 'offline',
        endpoint: 'http://127.0.0.1:9222',
        activeTasksCount: 0,
        errorMessage: 'Chrome DevTools debugging endpoint is offline.',
        setupInstructions: 'Run: google-chrome --remote-debugging-port=9222',
      });
    } finally {
      setTestingOpenClaw(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-indigo-100 text-indigo-700 rounded-lg">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Automation Center</h1>
              <p className="text-sm text-slate-500">
                Autonomous job discovery, matching engine, tailored document preparation, and local browser automation.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              const nextPaused = !policy.paused;
              const updated = { ...policy, paused: nextPaused };
              setPolicy(updated);
              handleSavePolicy(updated);
            }}
            className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
              policy.paused
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {policy.paused ? 'Resume Automation' : 'Pause All'}
          </button>
          <button
            onClick={() => {
              const nextStop = !policy.emergencyStop;
              const updated = { ...policy, emergencyStop: nextStop, paused: nextStop ? true : policy.paused };
              setPolicy(updated);
              handleSavePolicy(updated);
            }}
            className={`px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
              policy.emergencyStop
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-rose-600 text-white hover:bg-rose-700'
            }`}
          >
            {policy.emergencyStop ? 'Reset Emergency Stop' : 'Emergency Stop'}
          </button>
          <button
            onClick={handleRunDiscovery}
            disabled={discoveryRunning || policy.paused || policy.emergencyStop}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium shadow-sm transition-colors ${
              discoveryRunning || policy.paused || policy.emergencyStop
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            <RefreshCw className={`w-4 h-4 ${discoveryRunning ? 'animate-spin' : ''}`} />
            <span>{discoveryRunning ? 'Running Discovery...' : 'Run Job Search Now'}</span>
          </button>
        </div>
      </div>

      {/* Status banner */}
      {message && (
        <div
          className={`p-4 rounded-lg flex items-center space-x-3 text-sm ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-600" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Section 1: Application Modes */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 flex items-center space-x-2">
              <ShieldCheck className="w-5 h-5 text-indigo-600" />
              <span>Application Automation Modes</span>
            </h2>
            <p className="text-sm text-slate-500">
              Control the degree of autonomy YasaJobPilot exercises when applying for vacancies.
            </p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full font-semibold bg-slate-100 text-slate-700 uppercase tracking-wide">
            Active: {policy.mode.replace('_', ' ')}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {/* Mode A: Prepare */}
          <div
            onClick={() => handleSelectMode('discover_prepare')}
            className={`cursor-pointer rounded-lg border-2 p-4 transition-all ${
              policy.mode === 'discover_prepare'
                ? 'border-indigo-600 bg-indigo-50/40 shadow-sm'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-slate-900">Mode A: Discover & Prepare</span>
              {policy.mode === 'discover_prepare' && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-600 text-white font-semibold">Active</span>
              )}
            </div>
            <p className="text-xs text-slate-600 mb-3">
              Finds vacancies, computes match scores, and auto-generates tailored CVs and cover letters. Leaves
              applications as drafts.
            </p>
            <div className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
              ✓ 100% Zero-transmission safety
            </div>
          </div>

          {/* Mode B: Approval Required (Default) */}
          <div
            onClick={() => handleSelectMode('approval_required')}
            className={`cursor-pointer rounded-lg border-2 p-4 transition-all ${
              policy.mode === 'approval_required'
                ? 'border-indigo-600 bg-indigo-50/40 shadow-sm'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2">
                <span className="font-bold text-slate-900">Mode B: Approval Required</span>
                <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded font-bold uppercase">
                  Default
                </span>
              </div>
              {policy.mode === 'approval_required' && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-600 text-white font-semibold">Active</span>
              )}
            </div>
            <p className="text-xs text-slate-600 mb-3">
              Prepares complete applications and queues them in the Approval Queue. Human approval is strictly required
              before any email or form submission.
            </p>
            <div className="text-[11px] font-medium text-indigo-700 bg-indigo-50 px-2 py-1 rounded">
              ✓ Cryptographic SHA-256 Human Gate
            </div>
          </div>

          {/* Mode C: Auto-Apply */}
          <div
            onClick={() => handleSelectMode('auto_apply')}
            className={`cursor-pointer rounded-lg border-2 p-4 transition-all ${
              policy.mode === 'auto_apply'
                ? 'border-amber-600 bg-amber-50/40 shadow-sm'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2">
                <span className="font-bold text-slate-900">Mode C: Auto-Apply</span>
                <span className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded font-bold uppercase">
                  Gated
                </span>
              </div>
              {policy.mode === 'auto_apply' && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-600 text-white font-semibold">Active</span>
              )}
            </div>
            <p className="text-xs text-slate-600 mb-3">
              Automatically dispatches applications for vacancies meeting high-fit criteria. Limited to verified facts,
              daily caps, and assisted pre-submission review on forms.
            </p>
            <div className="text-[11px] font-medium text-amber-800 bg-amber-50 px-2 py-1 rounded">
              ⚠️ Requires Explicit Policy Consent
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Live Discovery Engine & Sources */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center space-x-2">
              <Radio className="w-5 h-5 text-indigo-600" />
              <span>Public Sri Lankan Job Sources</span>
            </h2>
            <span className="text-xs text-slate-500">Cloudflare Scheduled Cron</span>
          </div>

          <div className="space-y-3">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
              <div>
                <div className="font-medium text-slate-800 text-sm">ITPro.lk Sri Lanka Tech Jobs</div>
                <div className="text-xs text-slate-500">Live HTML card parsing • Software & Engineering roles</div>
              </div>
              <span className="text-xs px-2 py-1 bg-emerald-100 text-emerald-800 rounded font-medium">Active</span>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
              <div>
                <div className="font-medium text-slate-800 text-sm">TopJobs.lk Sri Lanka Network</div>
                <div className="text-xs text-slate-500">JobAdvertismentServlet link extraction • Tech listings</div>
              </div>
              <span className="text-xs px-2 py-1 bg-emerald-100 text-emerald-800 rounded font-medium">Active</span>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
              <div>
                <div className="font-medium text-slate-800 text-sm">WeWorkRemotely RSS 2.0</div>
                <div className="text-xs text-slate-500">Backend Programming RSS XML feed</div>
              </div>
              <span className="text-xs px-2 py-1 bg-emerald-100 text-emerald-800 rounded font-medium">Active</span>
            </div>
          </div>

          {discoveryStats && (
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-xs text-indigo-900 space-y-1">
              <div className="font-bold">Latest Discovery Results ({discoveryStats.timestamp}):</div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div>• Vacancies Found: {discoveryStats.itemsFound}</div>
                <div>• New Jobs Imported: {discoveryStats.itemsImported}</div>
                <div>• Jobs Updated: {discoveryStats.itemsUpdated}</div>
                <div>• Duplicates Filtered: {discoveryStats.duplicatesSkipped}</div>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Matching & Threshold Settings */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center space-x-2">
            <Sliders className="w-5 h-5 text-indigo-600" />
            <span>Matching & Safety Thresholds</span>
          </h2>

          <div className="space-y-4 pt-1">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="font-medium text-slate-700">Auto-Prepare Documents Threshold</span>
                <span className="font-bold text-indigo-600">{policy.minMatchScoreForDocuments}% match</span>
              </div>
              <input
                type="range"
                min="40"
                max="90"
                step="5"
                value={policy.minMatchScoreForDocuments}
                onChange={(e) => {
                  const updated = { ...policy, minMatchScoreForDocuments: parseInt(e.target.value, 10) };
                  setPolicy(updated);
                  handleSavePolicy(updated);
                }}
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <p className="text-xs text-slate-500 mt-1">
                Automatically generates tailored ATS CV & Cover Letter drafts when match score meets or exceeds this.
              </p>
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="font-medium text-slate-700">Auto-Apply Fit Score Threshold (Mode C)</span>
                <span className="font-bold text-amber-600">{policy.minMatchScoreForAutoApply ?? 80}% match</span>
              </div>
              <input
                type="range"
                min="70"
                max="95"
                step="5"
                value={policy.minMatchScoreForAutoApply ?? 80}
                onChange={(e) => {
                  const updated = { ...policy, minMatchScoreForAutoApply: parseInt(e.target.value, 10) };
                  setPolicy(updated);
                  handleSavePolicy(updated);
                }}
                className="w-full accent-amber-600 cursor-pointer"
              />
              <p className="text-xs text-slate-500 mt-1">
                When Mode C is active, vacancies meeting or exceeding this score are auto-approved for dispatch.
              </p>
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="font-medium text-slate-700">Daily Safety Application Cap</span>
                <span className="font-bold text-indigo-600">{policy.dailyApplicationLimit} apps / day</span>
              </div>
              <input
                type="range"
                min="1"
                max="15"
                step="1"
                value={policy.dailyApplicationLimit}
                onChange={(e) => {
                  const updated = { ...policy, dailyApplicationLimit: parseInt(e.target.value, 10) };
                  setPolicy(updated);
                  handleSavePolicy(updated);
                }}
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <p className="text-xs text-slate-500 mt-1">
                Maximum submissions permitted in a 24-hour window to protect email deliverability and reputation.
              </p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-sm">
              <span className="text-slate-700">Scheduled Discovery Cadence</span>
              <span className="font-medium text-slate-900">Every 6 Hours (Worker Cron)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Section 4: Workstation Bridge & Local Automation */}
      <div className="space-y-6">
        {/* Workstation Bridge Card */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Workstation Agent Bridge</h2>
                <p className="text-xs text-slate-500">
                  Outbound HTTPS bridge running on your workstation. Keeps documents local, handles loopback n8n and OpenClaw CDP without exposing ports.
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <span
                className={`text-xs px-2.5 py-1 rounded-full font-semibold ${
                  bridgeStatus?.status === 'online' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}
              >
                {bridgeStatus?.status === 'online' ? 'Bridge Connected' : 'Bridge Offline'}
              </span>
              <button
                onClick={async () => {
                  setRefreshingBridge(true);
                  await checkIntegrations();
                  setRefreshingBridge(false);
                }}
                disabled={refreshingBridge}
                className="p-1.5 text-slate-500 hover:text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                title="Refresh Status"
              >
                <RefreshCw className={`w-4 h-4 ${refreshingBridge ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-slate-500 block">Host Device</span>
              <span className="font-semibold text-slate-800">
                {bridgeStatus?.device?.hostname || 'Local Workstation'} ({bridgeStatus?.device?.platform || 'linux'})
              </span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-slate-500 block">Last Seen Heartbeat</span>
              <span className="font-semibold text-slate-800">
                {bridgeStatus?.lastSeen ? new Date(bridgeStatus.lastSeen).toLocaleTimeString() : 'Never'}
              </span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-slate-500 block">Privacy Boundary</span>
              <span className="font-semibold text-emerald-700">Zero Cloud Upload (Local Files Only)</span>
            </div>
          </div>

          {bridgeStatus?.status !== 'online' && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
              <div className="font-medium text-slate-700 flex items-center space-x-1">
                <Terminal className="w-3.5 h-3.5" />
                <span>To start the Workstation Agent Bridge locally:</span>
              </div>
              <code className="block bg-slate-900 text-slate-100 p-2 rounded text-[11px] font-mono select-all">
                node scripts/local-bridge.mjs
              </code>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* n8n Integration Card */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Cpu className="w-5 h-5 text-indigo-600" />
              <h2 className="text-lg font-semibold text-slate-900">Local n8n Workflow Engine</h2>
            </div>
            <span
              className={`text-xs px-2.5 py-1 rounded-full font-semibold ${
                n8nStatus?.status === 'online' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {n8nStatus?.status === 'online' ? 'Connected' : 'Offline / Standby'}
            </span>
          </div>

          <p className="text-xs text-slate-600">
            Dispatches webhook payloads to your local n8n instance at{' '}
            <code className="bg-slate-100 px-1 py-0.5 rounded text-indigo-600">http://127.0.0.1:5678</code> for complex
            asynchronous pipeline automation.
          </p>

          {n8nStatus?.status !== 'online' && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
              <div className="font-medium text-slate-700 flex items-center space-x-1">
                <Terminal className="w-3.5 h-3.5" />
                <span>To start local n8n runner:</span>
              </div>
              <code className="block bg-slate-900 text-slate-100 p-2 rounded text-[11px] font-mono select-all">
                npx n8n
              </code>
            </div>
          )}

          <div className="flex items-center space-x-3 pt-2">
            <button
              onClick={handleTestN8n}
              disabled={testingN8n}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 transition-colors"
            >
              {testingN8n ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              onClick={handleTriggerN8n}
              disabled={triggeringN8n}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-white rounded-lg hover:bg-slate-900 transition-colors"
            >
              {triggeringN8n ? 'Triggering...' : 'Dispatch Test Task'}
            </button>
          </div>
        </div>

        {/* OpenClaw Integration Card */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Globe className="w-5 h-5 text-indigo-600" />
              <h2 className="text-lg font-semibold text-slate-900">Local OpenClaw Browser Agent</h2>
            </div>
            <span
              className={`text-xs px-2.5 py-1 rounded-full font-semibold ${
                openClawStatus?.status === 'online' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {openClawStatus?.status === 'online' ? 'Chrome Ready' : 'Standby / Port 9222'}
            </span>
          </div>

          <p className="text-xs text-slate-600">
            Assists with career portal navigation and pre-filling online application forms via Chrome DevTools Protocol.
          </p>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
            <div className="font-bold flex items-center space-x-1">
              <Lock className="w-3.5 h-3.5 text-amber-700" />
              <span>Strict Safety Boundary:</span>
            </div>
            <div>
              • Pre-submission review gate is mandatory. Forms are NEVER auto-submitted.
              <br />• Automated LinkedIn interactions are strictly blocked by safety guardrails.
            </div>
          </div>

          {openClawStatus?.status !== 'online' && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
              <div className="font-medium text-slate-700 flex items-center space-x-1">
                <Terminal className="w-3.5 h-3.5" />
                <span>To launch remote debugging Chrome:</span>
              </div>
              <code className="block bg-slate-900 text-slate-100 p-2 rounded text-[11px] font-mono select-all">
                google-chrome --remote-debugging-port=9222
              </code>
            </div>
          )}

          <div className="flex items-center space-x-3 pt-2">
            <button
              onClick={handleTestOpenClaw}
              disabled={testingOpenClaw}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 transition-colors"
            >
              {testingOpenClaw ? 'Testing...' : 'Test Chrome CDP'}
            </button>
            <span className="text-xs text-slate-500">Active Tasks: {tasks.length}</span>
          </div>
        </div>
      </div>
    </div>

      {/* Consent Modal for Auto-Apply */}
      {showConsentModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4 border border-slate-200">
            <div className="flex items-center space-x-3 text-amber-600">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-lg font-bold text-slate-900">Confirm Auto-Apply Automation Policy</h3>
            </div>

            <div className="text-sm text-slate-600 space-y-2">
              <p>
                You are switching to <strong>Mode C: Auto-Apply</strong>. In this mode, YasaJobPilot may submit applications
                to employers whose postings exceed your match threshold.
              </p>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1 text-xs">
                <div className="font-semibold text-slate-800">Enforced Guardrails:</div>
                <div>• Strictly draws only from user-confirmed facts in your profile.</div>
                <div>• Zero personal document binary persistence in Cloudflare D1.</div>
                <div>• Bounded to maximum {policy.dailyApplicationLimit} applications / day.</div>
                <div>• Portal form submissions always pause for your final click.</div>
                <div>• LinkedIn automated applications are permanently prohibited.</div>
              </div>
            </div>

            <label className="flex items-center space-x-2 pt-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={consentCheck}
                onChange={(e) => setConsentCheck(e.target.checked)}
                className="w-4 h-4 rounded text-indigo-600 accent-indigo-600"
              />
              <span className="text-xs font-medium text-slate-700">
                I understand and authorize automatic applications under these guardrails.
              </span>
            </label>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowConsentModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmAutoApplyConsent}
                disabled={!consentCheck}
                className={`px-4 py-2 text-xs font-medium rounded-lg text-white transition-colors ${
                  consentCheck ? 'bg-amber-600 hover:bg-amber-700' : 'bg-slate-300 cursor-not-allowed'
                }`}
              >
                Activate Mode C
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
