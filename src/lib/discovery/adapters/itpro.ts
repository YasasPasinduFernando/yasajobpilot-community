import { DiscoveredVacancy, SourceAdapter } from '../types';

export class ITProAdapter implements SourceAdapter {
  key = 'itpro-lk';
  label = 'ITPro.lk Sri Lanka Tech Jobs';
  baseUrl = 'https://itpro.lk';

  async fetchVacancies(limit: number = 20): Promise<DiscoveredVacancy[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(this.baseUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`ITPro HTTP error: ${response.status} ${response.statusText}`);
      }

      const html = await response.text();
      return this.parseHtml(html, limit);
    } finally {
      clearTimeout(timeout);
    }
  }

  parseHtml(html: string, limit: number): DiscoveredVacancy[] {
    const vacancies: DiscoveredVacancy[] = [];
    const cardRegex = /<article class="job-card" id="(\d+)">([\s\S]*?)<\/article>/g;
    let match: RegExpExecArray | null;

    while ((match = cardRegex.exec(html)) !== null && vacancies.length < limit) {
      const externalId = match[1];
      const cardHtml = match[2];

      // Extract Job URL
      const linkMatch = cardHtml.match(/<a\s+href="([^"]+)"\s+class="jcl"/);
      const url = linkMatch ? linkMatch[1].trim() : `${this.baseUrl}/job/${externalId}`;

      // Extract Job Title
      const titleMatch = cardHtml.match(/<h3 class="jc-title">\s*([^<]+?)\s*<\/h3>/);
      const title = titleMatch ? titleMatch[1].trim() : 'Software Vacancy';

      // Extract Company Name
      const compMatch = cardHtml.match(/<span class="jc-company">\s*([^<]+?)\s*<\/span>/);
      const employer = compMatch ? compMatch[1].trim() : 'Tech Company';

      // Extract Location
      const locMatch = cardHtml.match(/<span class="la">\s*([^<]+?)\s*<\/span>/);
      const location = locMatch ? `${locMatch[1].trim()}, Sri Lanka` : 'Colombo, Sri Lanka';

      // Extract Posted Time
      const timeMatch = cardHtml.match(/<time[^>]+datetime="([^"]+)"/);
      const datePosted = timeMatch ? timeMatch[1].trim() : new Date().toISOString();

      // Determine work arrangement and skills heuristically from title and text
      const lowerText = `${title} ${employer} ${location}`.toLowerCase();
      let workArrangement: 'remote' | 'hybrid' | 'onsite' = 'hybrid';
      if (lowerText.includes('remote') || lowerText.includes('work from home')) {
        workArrangement = 'remote';
      } else if (lowerText.includes('onsite') || lowerText.includes('on-site')) {
        workArrangement = 'onsite';
      }

      const skills: string[] = [];
      const skillKeywords = [
        'Java', 'Spring Boot', 'TypeScript', 'JavaScript', 'React', 'Angular',
        'Node.js', 'Python', 'PHP', 'Laravel', '.NET', 'C#', 'SQL', 'PostgreSQL',
        'Oracle', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'Cloud', 'Flutter', 'Mobile',
        'QA', 'Automation', 'DevOps', 'Data', 'Security'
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
        location,
        workArrangement,
        employmentType: 'full-time',
        url,
        description: `${title} position at ${employer} in ${location}. Discovered via ITPro.lk directory.`,
        skills,
        requiredQualifications: [],
        applicationRoute: 'official form',
        datePosted,
      });
    }

    return vacancies;
  }
}
