import { DiscoveredVacancy, SourceAdapter } from '../types';

export class TopJobsAdapter implements SourceAdapter {
  key = 'topjobs-lk';
  label = 'TopJobs.lk Sri Lanka Job Network';
  baseUrl = 'https://topjobs.lk';

  async fetchVacancies(limit: number = 20): Promise<DiscoveredVacancy[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(`${this.baseUrl}/index.jsp`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`TopJobs HTTP error: ${response.status} ${response.statusText}`);
      }

      const html = await response.text();
      return this.parseHtml(html, limit);
    } finally {
      clearTimeout(timeout);
    }
  }

  parseHtml(html: string, limit: number): DiscoveredVacancy[] {
    const vacancies: DiscoveredVacancy[] = [];
    // Pattern: <span class="job-link"><a href="JavaScript:openSizeWindow('([^']+)'[^)]*\)">([^<]+)<h5>([^<]+)<\/h5><\/a><\/span>
    const linkRegex = /<span class="job-link">\s*<a\s+href="[^']*openSizeWindow\('([^']+)'[^)]*\)">([\s\S]*?)<h5>([^<]+)<\/h5>\s*<\/a>\s*<\/span>/g;
    let match: RegExpExecArray | null;

    while ((match = linkRegex.exec(html)) !== null && vacancies.length < limit) {
      const relUrl = match[1].trim();
      const rawTitle = match[2].replace(/<[^>]+>/g, '').trim();
      const employer = match[3].trim();

      const jcMatch = relUrl.match(/jc=([a-zA-Z0-9]+)/);
      const externalId = jcMatch ? jcMatch[1] : undefined;
      const url = relUrl.startsWith('http') ? relUrl : `${this.baseUrl}/${relUrl.replace(/^\/+/, '')}`;

      const title = rawTitle.replace(/\s+/g, ' ') || 'IT Professional';

      // Detect skills
      const skills: string[] = [];
      const skillKeywords = [
        'Java', 'Spring Boot', 'TypeScript', 'JavaScript', 'React', 'Angular',
        'Node.js', 'Python', 'PHP', 'Laravel', '.NET', 'C#', 'SQL', 'Oracle',
        'PostgreSQL', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'Cloud', 'Flutter',
        'Mobile', 'ERP', 'Support', 'QA', 'Architect', 'Lead'
      ];
      for (const kw of skillKeywords) {
        if (new RegExp(`\\b${kw}\\b`, 'i').test(title)) {
          skills.push(kw);
        }
      }
      if (skills.length === 0 && /(software|developer|engineer|programmer|web|coding|fullstack|backend|frontend)/i.test(title)) {
        skills.push('Software Engineering');
      }

      vacancies.push({
        externalId,
        sourceKey: this.key,
        title,
        employer,
        location: 'Colombo, Sri Lanka',
        workArrangement: 'hybrid',
        employmentType: 'full-time',
        url,
        description: `${title} vacancy at ${employer}. Listed on TopJobs.lk network.`,
        skills,
        requiredQualifications: [],
        applicationRoute: 'official form',
        datePosted: new Date().toISOString(),
      });
    }

    return vacancies;
  }
}
