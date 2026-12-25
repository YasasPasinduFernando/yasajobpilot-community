import { ProfileFact } from '../types';

export interface ParsedCvResult {
  candidateName: string;
  headline: string;
  email?: string;
  phone?: string;
  location?: string;
  yearsOfExperience: number;
  skills: string[];
  education: string[];
  experienceSummary: string[];
  facts: ProfileFact[];
  warnings: string[];
}

const KNOWN_SKILLS = [
  'Java', 'Spring Boot', 'Kotlin', 'Python', 'Django', 'FastAPI', 'Flask',
  'JavaScript', 'TypeScript', 'React', 'Next.js', 'Vue', 'Angular', 'Node.js', 'Express', 'NestJS',
  'PHP', 'Laravel', 'Symfony', 'C#', '.NET', 'Go', 'Rust', 'C++',
  'SQL', 'PostgreSQL', 'MySQL', 'Oracle', 'MongoDB', 'Redis', 'SQLite',
  'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'Cloudflare', 'Linux', 'Git', 'CI/CD', 'GitHub Actions',
  'REST API', 'GraphQL', 'Microservices', 'Kafka', 'RabbitMQ',
  'Selenium', 'Playwright', 'Cypress', 'JUnit', 'Vitest', 'Postman', 'QA', 'Test Automation',
  'Power BI', 'Tableau', 'Excel', 'Pandas', 'NumPy', 'Data Analysis', 'Statistics', 'ETL', 'Airflow',
  'Agile', 'Scrum', 'Jira', 'Project Management', 'Stakeholder Management', 'Risk Management', 'Budgeting',
  'Customer Service', 'Operations', 'Communication', 'Administration', 'Scheduling', 'Microsoft Office',
];

/**
 * Deterministic, local-first CV/resume text parser.
 * Never fabricates qualifications or experience. All extracted facts start as
 * `unverified` until explicitly reviewed and confirmed by the candidate.
 */
export function parseCvText(rawText: string, sourceLabel: string = 'uploaded-cv.txt'): ParsedCvResult {
  const warnings: string[] = [];
  const text = (rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    return {
      candidateName: 'Unnamed Applicant',
      headline: '',
      yearsOfExperience: 0,
      skills: [],
      education: [],
      experienceSummary: [],
      facts: [],
      warnings: ['CV text is empty. Paste or upload a plain-text or Markdown CV.'],
    };
  }

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const candidateName = (lines[0] || 'Unnamed Applicant').replace(/^#\s*/, '').slice(0, 80);
  const headline = lines[1] && !lines[1].includes('@') && !/^https?:/i.test(lines[1])
    ? lines[1].slice(0, 120)
    : '';

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(\+?\d[\d\s\-()]{7,18}\d)/);
  const locationMatch = text.match(/(?:Location|City|Based in)\s*:\s*([^\n|]+)/i);

  // Extract explicit years of experience only when stated verbatim
  let yearsOfExperience = 0;
  const yearsMatch = text.match(/\b(\d{1,2})\+?\s*years?\s+(?:of\s+)?experience\b/i);
  if (yearsMatch) {
    yearsOfExperience = Math.min(45, Math.max(0, parseInt(yearsMatch[1], 10)));
  } else {
    warnings.push('No explicit years-of-experience statement found; defaulting to 0 (entry level) until confirmed.');
  }

  // Match known skills case-insensitively with word boundaries
  const skills: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-zA-Z0-9])${escaped}s?(?:$|[^a-zA-Z0-9])`, 'i');
    if (re.test(text)) {
      skills.push(skill);
    }
  }

  // Extract sections naively via heading detection
  const education: string[] = [];
  const experienceSummary: string[] = [];
  let section: 'none' | 'experience' | 'education' | 'projects' = 'none';

  for (const line of lines) {
    if (/^(#+\s*)?(experience|work history|employment)/i.test(line)) {
      section = 'experience';
      continue;
    }
    if (/^(#+\s*)?(education|qualifications|academic)/i.test(line)) {
      section = 'education';
      continue;
    }
    if (/^(#+\s*)?(projects|portfolio)/i.test(line)) {
      section = 'projects';
      continue;
    }
    if (/^(#+\s*)?(skills|summary|contact|certifications|languages|references)/i.test(line)) {
      section = 'none';
      continue;
    }

    const cleaned = line.replace(/^[-*•]\s*/, '').trim();
    if (cleaned.length < 8) continue;

    if (section === 'education') education.push(cleaned);
    if (section === 'experience') experienceSummary.push(cleaned);
  }

  const now = new Date().toISOString();
  const facts: ProfileFact[] = [];

  for (const skill of skills) {
    const slug = skill.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    facts.push({
      id: `skill-${slug}`,
      category: 'technical_skill',
      claim_text: `Demonstrated proficiency in ${skill}`,
      state: 'unverified', // Always requires explicit user confirmation
      confidence: 0.75,
      source_path: sourceLabel,
      source_locator: 'cv-parser:keyword-match',
      privacy_classification: 'public',
      created_at: now,
    });
  }

  experienceSummary.slice(0, 8).forEach((entry, idx) => {
    facts.push({
      id: `exp-${idx + 1}`,
      category: 'experience',
      claim_text: entry,
      state: 'unverified',
      confidence: 0.7,
      source_path: sourceLabel,
      source_locator: `cv-parser:experience[${idx}]`,
      privacy_classification: 'public',
      created_at: now,
    });
  });

  education.slice(0, 4).forEach((entry, idx) => {
    facts.push({
      id: `edu-${idx + 1}`,
      category: 'education',
      claim_text: entry,
      state: 'unverified',
      confidence: 0.8,
      source_path: sourceLabel,
      source_locator: `cv-parser:education[${idx}]`,
      privacy_classification: 'public',
      created_at: now,
    });
  });

  if (skills.length === 0) {
    warnings.push('No known skills matched automatically. Review and add skills manually before running matching.');
  }

  return {
    candidateName,
    headline,
    email: emailMatch?.[0],
    phone: phoneMatch?.[1]?.trim(),
    location: locationMatch?.[1]?.trim(),
    yearsOfExperience,
    skills,
    education,
    experienceSummary,
    facts,
    warnings,
  };
}
