export type ApplicationMode = 'discover_prepare' | 'approval_required' | 'auto_apply';

export type AiProviderKind = 'none' | 'openai_compatible' | 'gemini' | 'anthropic';

export interface AutomationPolicySettings {
  mode: ApplicationMode;
  paused: boolean;
  emergencyStop: boolean;
  pauseReason?: string;
  scheduledDiscoveryEnabled: boolean;
  discoveryFrequencyHours: number;
  minMatchScoreForShortlist: number;
  autoPrepareDocuments: boolean;
  minMatchScoreForDocuments: number;
  minMatchScoreForAutoApply: number;
  dailyApplicationLimit: number;
  monthlyApplicationLimit: number;
  requireHumanApprovalForEmail: boolean;
  requireHumanApprovalForForms: boolean;
  pauseOnCaptcha: boolean;
  pauseOnSensitiveQuestions: boolean;
  keepRepliesAsDraftOnly: boolean;
  autoApplyExplicitConsentConfirmed: boolean;
  enabledSources: string[];
  aiProvider: AiProviderKind;
  updatedAt?: string;
}

export const DEFAULT_AUTOMATION_POLICY: AutomationPolicySettings = {
  mode: 'approval_required', // Safe default: review-before-submit
  paused: false,
  emergencyStop: false,
  scheduledDiscoveryEnabled: true,
  discoveryFrequencyHours: 6,
  minMatchScoreForShortlist: 50,
  autoPrepareDocuments: true,
  minMatchScoreForDocuments: 60,
  minMatchScoreForAutoApply: 80,
  dailyApplicationLimit: 5,
  monthlyApplicationLimit: 50,
  requireHumanApprovalForEmail: true,
  requireHumanApprovalForForms: true,
  pauseOnCaptcha: true,
  pauseOnSensitiveQuestions: true,
  keepRepliesAsDraftOnly: true,
  autoApplyExplicitConsentConfirmed: false,
  enabledSources: ['itpro-lk', 'topjobs-lk', 'rss-weworkremotely', 'ikman-lk'],
  aiProvider: 'none', // Local deterministic templates by default; zero external API calls
};
