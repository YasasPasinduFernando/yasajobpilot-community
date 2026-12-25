/**
 * Normalization & Deduplication Utilities for YasaJobPilot
 */

export function normalizeUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl.trim());
    url.hash = '';

    // Remove tracking and referral query parameters
    const paramsToRemove = [
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
      'ref', 'source', 'fbclid', 'gclid', 'igshid', 'mc_cid', 'mc_eid'
    ];
    for (const param of paramsToRemove) {
      url.searchParams.delete(param);
    }

    let pathname = url.pathname;
    if (pathname.length > 1 && pathname.endsWith('/')) {
      pathname = pathname.slice(0, -1);
    }
    url.pathname = pathname;

    return url.toString();
  } catch {
    return rawUrl.trim();
  }
}

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[-_/]/g, ' ')
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCompany(company: string): string {
  return company
    .toLowerCase()
    .replace(/\b(pvt|ltd|inc|llc|plc|corp|corporation|technologies|solutions|lanka|sri lanka)\b/gi, '')
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function generateJobFingerprint(job: {
  employer: string;
  title: string;
  location?: string;
  description?: string;
}): Promise<string> {
  const normCompany = normalizeCompany(job.employer);
  const normTitle = normalizeTitle(job.title);
  const normLoc = (job.location || '').toLowerCase().trim();
  const descSnippet = (job.description || '')
    .slice(0, 50)
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const rawFingerprint = `${normCompany}|${normTitle}|${normLoc}|${descSnippet}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(rawFingerprint);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
