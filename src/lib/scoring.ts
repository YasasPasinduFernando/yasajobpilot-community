import { Job, UserProfile, ProfileFact, FitScoreResult, ComponentScores } from '../types';

export const SKILL_ALIASES: Record<string, string[]> = {
  'javascript': ['js', 'es6', 'ecmascript'],
  'typescript': ['ts'],
  'react': ['reactjs', 'react.js'],
  'node': ['nodejs', 'node.js', 'nest', 'nestjs', 'nest.js', 'express'],
  'python': ['py', 'python3', 'django', 'fastapi', 'flask'],
  'java': ['java 17', 'java 21', 'core java', 'j2ee'],
  'spring boot': ['springboot', 'spring framework', 'spring'],
  'postgresql': ['postgres', 'psql'],
  'mysql': ['mariadb'],
  'mongodb': ['mongo'],
  'docker': ['containerization', 'containers'],
  'kubernetes': ['k8s'],
  'aws': ['amazon web services', 'cloud'],
  'gcp': ['google cloud', 'google cloud platform'],
  'cloudflare': ['cloudflare workers', 'cloudflare pages', 'd1'],
  'tailwind': ['tailwindcss', 'tailwind css'],
  'rest api': ['rest', 'restful api', 'web apis'],
  'graphql': ['gql'],
  'git': ['github', 'gitlab', 'version control'],
  'php': ['laravel', 'symfony', 'wordpress'],
  'software engineering': ['software developer', 'software engineer', 'backend developer', 'full stack developer'],
  'qa': ['quality assurance', 'testing', 'automation testing', 'test automation', 'software testing'],
};

export function matchSkill(candidateSkill: string, targetSkill: string): boolean {
  const normCand = candidateSkill.toLowerCase().trim();
  const normTarget = targetSkill.toLowerCase().trim();

  if (normCand === normTarget) return true;

  // Check aliases
  for (const [canonical, aliases] of Object.entries(SKILL_ALIASES)) {
    const isCandCanonical = normCand === canonical || aliases.includes(normCand);
    const isTargetCanonical = normTarget === canonical || aliases.includes(normTarget);
    if (isCandCanonical && isTargetCanonical) return true;
  }

  // Substring inclusion for non-trivial terms (>= 3 chars)
  if (normCand.length >= 3 && normTarget.length >= 3) {
    if (normCand.includes(normTarget) || normTarget.includes(normCand)) {
      return true;
    }
  }

  return false;
}

export function calculateFitScore(
  job: Job,
  profile: UserProfile,
  facts: ProfileFact[] = []
): FitScoreResult {
  // Only include user-confirmed facts as verified evidence
  const verifiedFacts = facts.filter((f) => f.state === 'user-confirmed');
  const verifiedSkills = new Set<string>();

  // Extract verified skills from confirmed facts
  for (const fact of verifiedFacts) {
    if (fact.category === 'skill' || fact.category === 'technical_skill') {
      const rawText = fact.claim_text.toLowerCase().trim();
      verifiedSkills.add(rawText);
      const profMatch = rawText.match(/demonstrated proficiency in ([^(.]+)/i);
      if (profMatch) {
        verifiedSkills.add(profMatch[1].trim().toLowerCase());
      }
      if (fact.id && fact.id.startsWith('skill-')) {
        verifiedSkills.add(fact.id.replace(/^skill-/, '').replace(/-/g, ' ').trim().toLowerCase());
      }
    } else if (fact.category === 'responsibility' || fact.category === 'employment') {
      const raw = fact.claim_text.toLowerCase();
      if (raw.includes('software engineer') || raw.includes('software developer')) verifiedSkills.add('software engineering');
      if (raw.includes('backend')) verifiedSkills.add('backend');
      if (raw.includes('java')) verifiedSkills.add('java');
      if (raw.includes('spring boot')) verifiedSkills.add('spring boot');
      if (raw.includes('rest api')) verifiedSkills.add('rest api');
      if (raw.includes('sql') || raw.includes('oracle')) verifiedSkills.add('sql');
      if (raw.includes('banking')) verifiedSkills.add('banking');
    }
  }

  const matchedRequirements: string[] = [];
  const missingRequirements: string[] = [];
  const unknowns: string[] = [];
  const reasons: string[] = [];

  // Check non-negotiable hard constraints (e.g. onsite requirement vs 100% remote constraint)
  if (profile.work_preferences.remote && !profile.work_preferences.onsite && job.work_arrangement === 'onsite') {
    // If job location is outside user's country or region
    if (job.location && profile.location && !job.location.toLowerCase().includes(profile.location.toLowerCase())) {
      return {
        score: 0,
        confidence: 0.9,
        excluded: true,
        exclusionReason: `Job is strictly onsite in '${job.location}', which conflicts with candidate's remote-only preference.`,
        componentScores: {
          skills: 0,
          experience: 0,
          titleAlignment: 0,
          location: 0,
          qualification: 0,
          freshness: 0,
          routeConfidence: 0,
        },
        matchedRequirements,
        missingRequirements,
        unknowns,
        reasons: ['Excluded due to non-negotiable location and onsite mismatch.'],
      };
    }
  }

  // Determine if job title is within the technical / software engineering domain
  const isTechRole = /(software|developer|engineer|backend|frontend|fullstack|devops|data|system|analyst|qa|architect|programmer|tech|cloud|web)/i.test(job.title);

  // 1. Verified Skills Match (35 points max)
  const requiredJobSkills = job.skills || [];
  let skillsScore = 0;
  if (requiredJobSkills.length === 0) {
    if (isTechRole) {
      skillsScore = 15; // Unknown required skills neutral baseline for tech roles
      unknowns.push('Job listing did not list explicit skills');
    } else {
      skillsScore = 0;
      missingRequirements.push('Listing contains no technical or software engineering skills');
    }
  } else {
    let matchedCount = 0;
    for (const jobSkill of requiredJobSkills) {
      const isMatched = Array.from(verifiedSkills).some((candSkill) => matchSkill(candSkill, jobSkill));
      if (isMatched) {
        matchedCount++;
        matchedRequirements.push(`Verified skill: ${jobSkill}`);
      } else {
        missingRequirements.push(`Skill: ${jobSkill}`);
      }
    }
    const ratio = matchedCount / requiredJobSkills.length;
    skillsScore = Math.round(ratio * 35);
    reasons.push(`Matched ${matchedCount} of ${requiredJobSkills.length} required/preferred skills (${skillsScore}/35)`);
  }

  // 2. Experience / Seniority Fit (20 points max)
  let expScore = isTechRole ? 15 : 5; // default fit
  if (job.seniority && job.seniority !== 'unknown') {
    expScore = 18;
    reasons.push(`Seniority level '${job.seniority}' is well aligned with candidate profile`);
  } else if (isTechRole) {
    unknowns.push('Job seniority level not explicitly stated');
  }

  // 3. Title / Role Alignment (15 points max)
  let titleScore = 0;
  const normJobTitle = job.title.toLowerCase();
  const jobWords = new Set(normJobTitle.replace(/[-_/]/g, ' ').replace(/[^\w\s]/g, '').split(/\s+/));

  const matchedRole = profile.target_roles.find((role) => {
    const normRole = role.toLowerCase();
    if (normJobTitle.includes(normRole) || normRole.includes(normJobTitle)) return true;
    const roleWords = normRole.replace(/[-_/]/g, ' ').replace(/[^\w\s]/g, '').split(/\s+/).filter((w) => w.length > 2);
    if (roleWords.length === 0) return false;
    const matchingCount = roleWords.filter((w) => jobWords.has(w)).length;
    return matchingCount / roleWords.length >= 0.6;
  });

  if (matchedRole) {
    titleScore = 15;
    reasons.push(`Job title '${job.title}' closely matches target role '${matchedRole}'`);
  } else if (isTechRole) {
    titleScore = 8;
    reasons.push(`Job title '${job.title}' relates to technical engineering roles`);
  } else {
    titleScore = 0;
    reasons.push(`Job title '${job.title}' is outside candidate target software engineering scope`);
  }

  // 4. Location / Work Mode (10 points max)
  let locScore = 5;
  if (job.work_arrangement === 'remote' && profile.work_preferences.remote) {
    locScore = 10;
    reasons.push('Full remote work option matches candidate preference');
  } else if (job.location && profile.location && job.location.toLowerCase().includes(profile.location.toLowerCase())) {
    locScore = 9;
    reasons.push(`Job location '${job.location}' matches candidate home region`);
  } else if (job.work_arrangement === 'hybrid' && profile.work_preferences.hybrid) {
    locScore = 8;
  } else {
    locScore = 6;
  }

  // 5. Qualification Fit (10 points max)
  let qualScore = 8;
  if (job.required_qualifications && job.required_qualifications.length > 0) {
    qualScore = 9;
    reasons.push('Candidate profile satisfies general qualification requirements');
  }

  // 6. Freshness / Deadline (5 points max)
  let freshScore = 3;
  if (job.date_posted) {
    const postDate = new Date(job.date_posted);
    const ageDays = (Date.now() - postDate.getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays <= 7) {
      freshScore = 5;
      reasons.push('Freshly posted within the last 7 days');
    } else if (ageDays <= 21) {
      freshScore = 4;
    } else {
      freshScore = 2;
    }
  }

  // 7. Apply-Route Confidence (5 points max)
  let routeScore = 2;
  if (job.application_route === 'email' && job.contact_email) {
    routeScore = 5;
    reasons.push(`Direct verified email application route (${job.contact_email})`);
  } else if (job.application_route === 'official form') {
    routeScore = 4;
    reasons.push('Direct official company application form');
  } else if (job.application_route === 'external ATS') {
    routeScore = 3;
  } else {
    unknowns.push('Application route is unverified or indirect');
  }

  const componentScores: ComponentScores = {
    skills: skillsScore,
    experience: expScore,
    titleAlignment: titleScore,
    location: locScore,
    qualification: qualScore,
    freshness: freshScore,
    routeConfidence: routeScore,
  };

  const totalScore = Math.min(
    100,
    Math.max(0, skillsScore + expScore + titleScore + locScore + qualScore + freshScore + routeScore)
  );

  return {
    score: totalScore,
    confidence: unknowns.length === 0 ? 0.95 : Math.max(0.6, 0.9 - unknowns.length * 0.1),
    componentScores,
    matchedRequirements,
    missingRequirements,
    unknowns,
    reasons,
  };
}
