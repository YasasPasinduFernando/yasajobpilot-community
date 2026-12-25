export type EmailClassification =
  | 'interview_request'
  | 'offer'
  | 'assessment'
  | 'follow_up'
  | 'rejection'
  | 'automated_ack'
  | 'unrelated';

export interface ClassificationResult {
  category: EmailClassification;
  confidence: number;
  requiresAction: boolean;
  reason: string;
  suggestedDraftReply: string;
  draftOnly: true; // Hard guarantee: recruiter replies are always drafts by default
}

export function classifyRecruiterEmail(
  subject: string,
  body: string,
  candidateName: string = 'Applicant'
): ClassificationResult {
  const text = `${subject || ''}\n${body || ''}`.toLowerCase();

  if (/\b(offer letter|pleased to offer|formal offer|compensation package)\b/.test(text)) {
    return {
      category: 'offer',
      confidence: 0.92,
      requiresAction: true,
      reason: 'Message contains formal job offer keywords.',
      draftOnly: true,
      suggestedDraftReply: `Dear Hiring Team,\n\nThank you very much for the offer. I am excited about the opportunity and would like to review the full details carefully before getting back to you.\n\nCould you please confirm the deadline for my response?\n\nBest regards,\n${candidateName}`,
    };
  }

  if (/\b(interview|introductory call|schedule a call|meet with|availability|zoom|google meet|teams call|30-minute)\b/.test(text)) {
    return {
      category: 'interview_request',
      confidence: 0.9,
      requiresAction: true,
      reason: 'Message asks to schedule an interview or introductory call.',
      draftOnly: true,
      suggestedDraftReply: `Hi Hiring Team,\n\nThank you for getting back to me. I would be happy to join a call to discuss the role.\n\nPlease share your preferred date, time, and timezone (or a booking link), and I will confirm promptly.\n\nBest regards,\n${candidateName}`,
    };
  }

  if (/\b(technical test|coding challenge|assessment|take-home|hackerrank|codility|assignment)\b/.test(text)) {
    return {
      category: 'assessment',
      confidence: 0.88,
      requiresAction: true,
      reason: 'Message references a technical test or take-home assessment.',
      draftOnly: true,
      suggestedDraftReply: `Hi Hiring Team,\n\nThank you for sending the assessment details. I have received them and will review the instructions and deadline carefully.\n\nBest regards,\n${candidateName}`,
    };
  }

  if (/\b(unfortunately|not moving forward|other candidates|regret to inform|position has been filled)\b/.test(text)) {
    return {
      category: 'rejection',
      confidence: 0.91,
      requiresAction: false,
      reason: 'Message indicates the application is not moving forward.',
      draftOnly: true,
      suggestedDraftReply: `Dear Hiring Team,\n\nThank you for letting me know and for considering my application. I appreciate your time and wish your team all the best in filling the role.\n\nBest regards,\n${candidateName}`,
    };
  }

  if (/\b(auto-reply|automated message|do not reply|noreply|we have received your application|application received|thank you for applying)\b/.test(text)) {
    return {
      category: 'automated_ack',
      confidence: 0.85,
      requiresAction: false,
      reason: 'Automated acknowledgement confirming application receipt.',
      draftOnly: true,
      suggestedDraftReply: '',
    };
  }

  if (/\b(application|role|position|resume|cv|hiring|recruiter|next steps)\b/.test(text)) {
    return {
      category: 'follow_up',
      confidence: 0.68,
      requiresAction: true,
      reason: 'Hiring-related message requiring human review.',
      draftOnly: true,
      suggestedDraftReply: `Hi Hiring Team,\n\nThank you for your message regarding my application. I am happy to share any additional information you need.\n\nBest regards,\n${candidateName}`,
    };
  }

  return {
    category: 'unrelated',
    confidence: 0.6,
    requiresAction: false,
    reason: 'No strong hiring or application correlation keywords detected.',
    draftOnly: true,
    suggestedDraftReply: '',
  };
}
