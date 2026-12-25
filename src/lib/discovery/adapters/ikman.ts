import { DiscoveredVacancy, SourceAdapter } from '../types';

export class IkmanJobsAdapter implements SourceAdapter {
  key = 'ikman-jobs-lk';
  label = 'ikman.lk Sri Lanka Jobs';
  baseUrl = 'https://ikman.lk/en/ads/sri-lanka/jobs';

  async fetchVacancies(limit: number = 20): Promise<DiscoveredVacancy[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(`${this.baseUrl}?query=software`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`ikman HTTP error: ${response.status} ${response.statusText}`);
      }

      const html = await response.text();
      return this.parseHtml(html, limit);
    } finally {
      clearTimeout(timeout);
    }
  }

  parseHtml(html: string, limit: number): DiscoveredVacancy[] {
    const vacancies: DiscoveredVacancy[] = [];
    const schemaRegex = /<script data-testid='serp_listing_schema' type="application\/ld\+json">([\s\S]*?)<\/script>/;
    const match = schemaRegex.exec(html);

    if (!match) {
      return vacancies;
    }

    try {
      const data = JSON.parse(match[1]);
      const items = Array.isArray(data.itemListElement) ? data.itemListElement : [];

      for (const item of items) {
        if (vacancies.length >= limit) break;
        if (!item.name || !item.url) continue;

        const rawTitle = String(item.name).trim();
        const url = String(item.url).trim();

        // Extract external ID from URL slug (e.g. software-technician-colombo-123)
        const slugMatch = url.match(/\/en\/ad\/([a-zA-Z0-9-]+)/);
        const externalId = slugMatch ? slugMatch[1] : `ikman_${vacancies.length}`;

        // Infer location from slug (e.g. -colombo, -gampaha, -kandy)
        let location = 'Colombo, Sri Lanka';
        const locMatches = ['colombo', 'gampaha', 'kandy', 'galle', 'kurunegala', 'matara', 'jaffna'];
        for (const loc of locMatches) {
          if (url.toLowerCase().includes(loc) || rawTitle.toLowerCase().includes(loc)) {
            location = `${loc.charAt(0).toUpperCase() + loc.slice(1)}, Sri Lanka`;
            break;
          }
        }

        // Keywords detection
        const skillKeywords = [
          'Java', 'Spring Boot', 'TypeScript', 'JavaScript', 'React', 'Angular',
          'Node.js', 'Python', 'PHP', 'Laravel', '.NET', 'C#', 'SQL', 'PostgreSQL',
          'Oracle', 'Docker', 'Kubernetes', 'AWS', 'Cloud', 'Mobile', 'QA', 'Technician'
        ];
        const skills: string[] = [];
        for (const kw of skillKeywords) {
          if (new RegExp(`\\b${kw}\\b`, 'i').test(rawTitle)) {
            skills.push(kw);
          }
        }
        if (skills.length === 0) {
          skills.push('Technical Support');
        }

        vacancies.push({
          externalId,
          sourceKey: this.key,
          title: rawTitle,
          employer: 'ikman Advertised Employer',
          location,
          workArrangement: rawTitle.toLowerCase().includes('home') ? 'remote' : 'onsite',
          employmentType: 'full-time',
          url,
          description: `${rawTitle} listed on ikman.lk marketplace. Location: ${location}.`,
          skills,
          requiredQualifications: [],
          applicationRoute: 'official form',
          datePosted: new Date().toISOString(),
        });
      }
    } catch {
      // Return any collected vacancies if JSON parse fails
    }

    return vacancies;
  }
}
