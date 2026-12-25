import { InboundMessage, Application, Job, EmployerReplyRecord } from '../../types';

export interface ReplyMatchCandidate {
  application: Application;
  job: Job;
  outboundMessageIds: string[];
}

export function extractDomainFromEmail(email: string): string {
  const match = email.match(/@([a-zA-Z0-9.-]+)/);
  return match ? match[1].toLowerCase().trim() : '';
}

export function correlateReplyToApplication(
  msg: InboundMessage,
  candidates: ReplyMatchCandidate[]
): {
  matchedCandidate?: ReplyMatchCandidate;
  confidence: number;
  matchReason: string;
} {
  const senderDomain = extractDomainFromEmail(msg.from);
  const normSubject = msg.subject.toLowerCase().replace(/^(re|fwd|fw):\s*/gi, '').trim();

  // 1. Direct In-Reply-To or References Header Match (Highest confidence)
  const incomingReferences = new Set<string>();
  if (msg.inReplyTo) incomingReferences.add(msg.inReplyTo.trim().toLowerCase());
  if (msg.references) {
    for (const ref of msg.references) {
      incomingReferences.add(ref.trim().toLowerCase());
    }
  }

  for (const cand of candidates) {
    for (const outId of cand.outboundMessageIds) {
      if (incomingReferences.has(outId.trim().toLowerCase())) {
        return {
          matchedCandidate: cand,
          confidence: 1.0,
          matchReason: `Direct RFC In-Reply-To / References header match (${outId})`,
        };
      }
    }
  }

  // 2. Subject Thread Matching (High confidence)
  for (const cand of candidates) {
    const jobTitle = cand.job.title.toLowerCase();
    const company = cand.job.employer.toLowerCase();

    const titleMatch = normSubject.includes(jobTitle);
    const companyMatch = normSubject.includes(company);

    if (titleMatch && companyMatch) {
      return {
        matchedCandidate: cand,
        confidence: 0.9,
        matchReason: `Subject contains both job title '${cand.job.title}' and employer '${cand.job.employer}'`,
      };
    } else if (titleMatch) {
      return {
        matchedCandidate: cand,
        confidence: 0.8,
        matchReason: `Subject contains job title '${cand.job.title}'`,
      };
    }
  }

  // 3. Sender Domain Matching (Moderate confidence)
  if (senderDomain) {
    const domainMatches = candidates.filter((cand) => {
      if (cand.application.contact_email && extractDomainFromEmail(cand.application.contact_email) === senderDomain) {
        return true;
      }
      try {
        const jobUrl = new URL(cand.job.canonical_url);
        return jobUrl.hostname.includes(senderDomain) || senderDomain.includes(jobUrl.hostname);
      } catch {
        return false;
      }
    });

    if (domainMatches.length === 1) {
      return {
        matchedCandidate: domainMatches[0],
        confidence: 0.7,
        matchReason: `Sender domain '${senderDomain}' matches employer contact domain`,
      };
    }
  }

  // 4. Unmatched Fallback
  return {
    matchedCandidate: undefined,
    confidence: 0.0,
    matchReason: 'Unmatched: no reliable correlation found. Routed to manual review queue.',
  };
}

export function buildEmployerReplyRecord(
  msg: InboundMessage,
  matchResult: ReturnType<typeof correlateReplyToApplication>
): EmployerReplyRecord {
  return {
    id: `reply_${crypto.randomUUID()}`,
    message_id: msg.messageId,
    thread_id: msg.threadId,
    in_reply_to: msg.inReplyTo,
    sender: msg.from,
    sender_domain: extractDomainFromEmail(msg.from),
    subject: msg.subject,
    received_at: msg.date,
    matched_application_id: matchResult.matchedCandidate?.application.id,
    match_confidence: matchResult.confidence,
    match_reason: matchResult.matchReason,
    preview_snippet: msg.snippet,
    reply_state: 'unread',
    notification_status: 'pending',
  };
}
