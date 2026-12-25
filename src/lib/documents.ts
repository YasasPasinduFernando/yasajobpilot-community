import { Job, UserProfile, ProfileFact } from '../types';

export interface GeneratedDocument {
  documentType: 'cv' | 'cover_letter';
  title: string;
  renderedText: string;
  renderedHtml: string;
  usedFacts: string[];
  versionHash: string;
}

export interface GeneratedEmail {
  subject: string;
  body: string;
  recipient: string;
  usedFacts: string[];
}

export function sanitizeHumanTone(text: string): string {
  // Replace em dashes, en dashes, and double hyphens with clean punctuation
  let cleaned = text.replace(/—/g, ', ').replace(/–/g, '-').replace(/--/g, ', ');
  // Avoid robotic AI clichés and hyperbolic buzzwords
  cleaned = cleaned.replace(/\b(testament to|delve into|tapestry of|spearheading|spearheaded an innovative|spearheaded|spearhead)\b/gi, 'leading');
  cleaned = cleaned.replace(/\b(serves as a testament|is a testament)\b/gi, 'shows');
  cleaned = cleaned.replace(/\b(leverage|leveraged|leveraging)\b/gi, 'use');
  cleaned = cleaned.replace(/\b(pivotal role|pivotal)\b/gi, 'key role');
  cleaned = cleaned.replace(/\b(furthermore|moreover|in conclusion)\b/gi, 'also');
  cleaned = cleaned.replace(/\b(meticulously|meticulous)\b/gi, 'carefully');
  cleaned = cleaned.replace(/\b(seamlessly|orchestrated a seamless)\b/gi, 'smoothly');
  cleaned = cleaned.replace(/\s+/g, ' ');
  return cleaned.trim();
}

export async function generateTailoredCV(
  job: Job,
  profile: UserProfile,
  facts: ProfileFact[] = []
): Promise<GeneratedDocument> {
  const confirmedFacts = facts.filter((f) => f.state === 'user-confirmed');

  const skills = confirmedFacts
    .filter((f) => f.category === 'skill' || f.category === 'technical_skill')
    .map((f) => f.claim_text);
  const experiences = confirmedFacts
    .filter((f) => f.category === 'experience' || f.category === 'employment' || f.category === 'responsibility')
    .map((f) => f.claim_text);
  const projects = confirmedFacts.filter((f) => f.category === 'project').map((f) => f.claim_text);
  const education = confirmedFacts
    .filter((f) => f.category === 'education' || f.category === 'certification')
    .map((f) => f.claim_text);

  const usedFacts: string[] = [
    ...skills,
    ...experiences,
    ...projects,
    ...education,
  ];

  const header = `${profile.display_name.toUpperCase()}\n${profile.location || 'Colombo, Sri Lanka'} | ${profile.contact_email} ${profile.phone ? '| ' + profile.phone : ''}\nPortfolio: ${profile.portfolio_url || 'https://portfolio.example.com'} | GitHub: ${profile.github_url || 'N/A'}`;

  const summary = `Professional Software Engineer with strong background in backend systems, scalable cloud architectures, and modern web applications. Applying for ${job.title} at ${job.employer}.`;

  const skillsSection = skills.length > 0 ? `CORE SKILLS & TECHNOLOGIES\n${skills.join(' • ')}` : '';
  const expSection = experiences.length > 0 ? `PROFESSIONAL EXPERIENCE\n${experiences.map((e) => `• ${e}`).join('\n')}` : '';
  const projSection = projects.length > 0 ? `KEY PROJECTS\n${projects.map((p) => `• ${p}`).join('\n')}` : '';
  const eduSection = education.length > 0 ? `EDUCATION & CREDENTIALS\n${education.map((ed) => `• ${ed}`).join('\n')}` : '';

  const rawText = [header, summary, skillsSection, expSection, projSection, eduSection]
    .filter(Boolean)
    .join('\n\n');

  const renderedText = sanitizeHumanTone(rawText);

  const renderedHtml = `
    <div style="font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; color: #1e293b; line-height: 1.5; font-size: 11pt;">
      <div style="border-bottom: 2px solid #0284c7; padding-bottom: 8px; margin-bottom: 16px;">
        <h1 style="margin: 0; font-size: 20pt; color: #0f172a; text-transform: uppercase;">${profile.display_name}</h1>
        <p style="margin: 4px 0 0 0; color: #475569; font-size: 10pt;">
          ${profile.location || 'Colombo, Sri Lanka'} | ${profile.contact_email} ${profile.phone ? '| ' + profile.phone : ''}<br/>
          <a href="${profile.portfolio_url}" style="color: #0284c7;">Portfolio</a> | <a href="${profile.github_url}" style="color: #0284c7;">GitHub</a>
        </p>
      </div>
      <div style="margin-bottom: 16px;">
        <h3 style="margin: 0 0 4px 0; font-size: 11pt; color: #0284c7; border-bottom: 1px solid #e2e8f0; text-transform: uppercase;">Professional Summary</h3>
        <p style="margin: 0;">${summary}</p>
      </div>
      ${skills.length > 0 ? `
      <div style="margin-bottom: 16px;">
        <h3 style="margin: 0 0 4px 0; font-size: 11pt; color: #0284c7; border-bottom: 1px solid #e2e8f0; text-transform: uppercase;">Core Skills</h3>
        <p style="margin: 0;">${skills.join(' • ')}</p>
      </div>` : ''}
      ${experiences.length > 0 ? `
      <div style="margin-bottom: 16px;">
        <h3 style="margin: 0 0 4px 0; font-size: 11pt; color: #0284c7; border-bottom: 1px solid #e2e8f0; text-transform: uppercase;">Experience</h3>
        <ul style="margin: 0; padding-left: 20px;">
          ${experiences.map((e) => `<li>${e}</li>`).join('')}
        </ul>
      </div>` : ''}
      ${projects.length > 0 ? `
      <div style="margin-bottom: 16px;">
        <h3 style="margin: 0 0 4px 0; font-size: 11pt; color: #0284c7; border-bottom: 1px solid #e2e8f0; text-transform: uppercase;">Key Projects</h3>
        <ul style="margin: 0; padding-left: 20px;">
          ${projects.map((p) => `<li>${p}</li>`).join('')}
        </ul>
      </div>` : ''}
      ${education.length > 0 ? `
      <div style="margin-bottom: 16px;">
        <h3 style="margin: 0 0 4px 0; font-size: 11pt; color: #0284c7; border-bottom: 1px solid #e2e8f0; text-transform: uppercase;">Education</h3>
        <ul style="margin: 0; padding-left: 20px;">
          ${education.map((ed) => `<li>${ed}</li>`).join('')}
        </ul>
      </div>` : ''}
    </div>
  `.trim();

  const encoder = new TextEncoder();
  const hashBuf = await crypto.subtle.digest('SHA-256', encoder.encode(renderedText));
  const versionHash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');

  return {
    documentType: 'cv',
    title: `${profile.display_name} - ${job.title} CV`,
    renderedText,
    renderedHtml,
    usedFacts,
    versionHash,
  };
}

export async function generateCoverLetter(
  job: Job,
  profile: UserProfile,
  facts: ProfileFact[] = []
): Promise<GeneratedDocument> {
  const confirmedFacts = facts.filter((f) => f.state === 'user-confirmed');
  const confirmedSkills = confirmedFacts
    .filter((f) => f.category === 'skill' || f.category === 'technical_skill')
    .map((f) => f.claim_text);
  const relevantProjects = confirmedFacts.filter((f) => f.category === 'project').map((f) => f.claim_text);

  const usedFacts = [...confirmedSkills.slice(0, 4), ...relevantProjects.slice(0, 2)];

  const dateStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  const rawText = `
${profile.display_name}
${profile.location || 'Colombo, Sri Lanka'}
${profile.contact_email}
${dateStr}

Hiring Team
${job.employer}

Dear Hiring Team,

I am writing to express my strong interest in the ${job.title} position at ${job.employer}. With hands-on engineering experience in building dependable, high-performance systems and cloud-native solutions, I am excited about the opportunity to contribute to your team.

${confirmedSkills.length > 0 ? `Throughout my career, I have worked extensively with ${confirmedSkills.slice(0, 4).join(', ')}. ` : ''}${relevantProjects.length > 0 ? `In recent work, I ${relevantProjects[0].toLowerCase()}. ` : ''}I take pride in writing clean, well-tested code and designing systems that scale gracefully.

${job.employer}'s focus on excellence aligns well with my background. I would welcome the opportunity to discuss how my technical skills and practical approach can support your engineering goals.

Thank you for your time and consideration.

Sincerely,
${profile.display_name}
`.trim();

  const renderedText = sanitizeHumanTone(rawText);

  const renderedHtml = `
    <div style="font-family: Arial, sans-serif; max-width: 750px; margin: 0 auto; color: #1e293b; line-height: 1.6; font-size: 11pt;">
      <p style="margin: 0 0 16px 0;"><strong>${profile.display_name}</strong><br/>${profile.location || 'Colombo, Sri Lanka'}<br/>${profile.contact_email}</p>
      <p style="margin: 0 0 20px 0;">${dateStr}</p>
      <p style="margin: 0 0 16px 0;"><strong>Hiring Team</strong><br/>${job.employer}</p>
      <p style="margin: 0 0 16px 0;">Dear Hiring Team,</p>
      <p style="margin: 0 0 16px 0;">I am writing to express my strong interest in the ${job.title} position at ${job.employer}. With hands-on engineering experience in building dependable, high-performance systems and cloud-native solutions, I am excited about the opportunity to contribute to your team.</p>
      <p style="margin: 0 0 16px 0;">${confirmedSkills.length > 0 ? `Throughout my career, I have worked extensively with ${confirmedSkills.slice(0, 4).join(', ')}. ` : ''}${relevantProjects.length > 0 ? `In recent work, I ${relevantProjects[0].toLowerCase()}. ` : ''}I take pride in writing clean, well-tested code and designing systems that scale gracefully.</p>
      <p style="margin: 0 0 16px 0;">${job.employer}'s focus on excellence aligns well with my background. I would welcome the opportunity to discuss how my technical skills and practical approach can support your engineering goals.</p>
      <p style="margin: 0 0 24px 0;">Thank you for your time and consideration.</p>
      <p style="margin: 0;">Sincerely,<br/><strong>${profile.display_name}</strong></p>
    </div>
  `.trim();

  const encoder = new TextEncoder();
  const hashBuf = await crypto.subtle.digest('SHA-256', encoder.encode(renderedText));
  const versionHash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');

  return {
    documentType: 'cover_letter',
    title: `${profile.display_name} - Cover Letter (${job.employer})`,
    renderedText,
    renderedHtml,
    usedFacts,
    versionHash,
  };
}

export function generateRecruiterEmail(
  job: Job,
  profile: UserProfile,
  facts: ProfileFact[] = []
): GeneratedEmail {
  const confirmedFacts = facts.filter((f) => f.state === 'user-confirmed');
  const skills = confirmedFacts
    .filter((f) => f.category === 'skill' || f.category === 'technical_skill')
    .map((f) => f.claim_text);

  const recipient = job.contact_email || '';
  const subject = `Application: ${job.title} - ${profile.display_name}`;

  const body = `Dear ${job.employer} Team,

I hope this email finds you well.

I am writing to apply for the ${job.title} position at ${job.employer}. With practical experience in ${skills.slice(0, 3).join(', ')}, I believe my background aligns well with your team's technical requirements.

I have attached my CV and cover letter for your review. You can also view my portfolio at ${profile.portfolio_url || 'https://portfolio.example.com'}.

I look forward to hearing from you regarding potential next steps.

Best regards,

${profile.display_name}
${profile.contact_email}
${profile.phone ? profile.phone + '\n' : ''}${profile.location || 'Colombo, Sri Lanka'}`.trim();

  return {
    subject,
    body: sanitizeHumanTone(body),
    recipient,
    usedFacts: skills.slice(0, 3),
  };
}
