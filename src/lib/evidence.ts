import { ProfileFact } from '../types';

export interface EvidenceValidationResult {
  valid: boolean;
  unverifiedClaims: string[];
  rejectedClaims: string[];
  confirmedClaims: string[];
  warnings: string[];
}

/**
 * Validates a list of factual assertions against the candidate's verified profile facts.
 * Strict rule: Claims that are 'unverified' or 'rejected' cannot be presented as verified facts.
 */
export function validateEvidenceClaims(
  proposedClaims: string[],
  profileFacts: ProfileFact[]
): EvidenceValidationResult {
  const confirmedClaims: string[] = [];
  const unverifiedClaims: string[] = [];
  const rejectedClaims: string[] = [];
  const warnings: string[] = [];

  const factMap = new Map<string, ProfileFact>();
  for (const fact of profileFacts) {
    factMap.set(fact.claim_text.toLowerCase().trim(), fact);
  }

  for (const claim of proposedClaims) {
    const normClaim = claim.toLowerCase().trim();
    const matchedFact = factMap.get(normClaim);

    if (!matchedFact) {
      // Claim does not exist in profile facts database at all
      unverifiedClaims.push(claim);
      warnings.push(`Claim "${claim}" has no supporting record in candidate profile.`);
    } else if (matchedFact.state === 'rejected') {
      rejectedClaims.push(claim);
      warnings.push(`Claim "${claim}" was explicitly rejected by the user.`);
    } else if (matchedFact.state === 'unverified') {
      unverifiedClaims.push(claim);
      warnings.push(`Claim "${claim}" is pending user verification.`);
    } else {
      confirmedClaims.push(claim);
    }
  }

  const valid = unverifiedClaims.length === 0 && rejectedClaims.length === 0;

  return {
    valid,
    unverifiedClaims,
    rejectedClaims,
    confirmedClaims,
    warnings,
  };
}
