import { DiscoveredVacancy, SourceAdapter } from '../types';

export class RssFeedAdapter implements SourceAdapter {
  key: string;
  label: string;
  baseUrl: string;

  constructor(key: string, label: string, feedUrl: string) {
    this.key = key;
    this.label = label;
    this.baseUrl = feedUrl;
  }

  async fetchVacancies(limit: number = 20): Promise<DiscoveredVacancy[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(this.baseUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; YasaJobPilot/1.0; +http://127.0.0.1:4173)',
          'Accept': 'application/rss+xml, application/xml, text/xml, */*',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`RSS feed HTTP error: ${response.status} ${response.statusText}`);
      }

      const xml = await response.text();
      return this.parseXml(xml, limit);
    } finally {
      clearTimeout(timeout);
    }
  }

  parseXml(xml: string, limit: number): DiscoveredVacancy[] {
    const vacancies: DiscoveredVacancy[] = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match: RegExpExecArray | null;

    while ((match = itemRegex.exec(xml)) !== null && vacancies.length < limit) {
      const itemContent = match[1];

      // Extract title
      const titleMatch = itemContent.match(/<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/i);
      const rawTitle = titleMatch ? titleMatch[1].trim() : 'Software Engineer';

      // Often "Company: Role" or "Role at Company"
      let employer = 'Technology Employer';
      let title = rawTitle;
      if (rawTitle.includes(':')) {
        const parts = rawTitle.split(':');
        employer = parts[0].trim();
        title = parts.slice(1).join(':').trim();
      } else if (rawTitle.includes(' at ')) {
        const parts = rawTitle.split(' at ');
        title = parts[0].trim();
        employer = parts.slice(1).join(' at ').trim();
      }

      // Extract link
      const linkMatch = itemContent.match(/<link>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/link>/i);
      const url = linkMatch ? linkMatch[1].trim() : this.baseUrl;

      // Extract description
      const descMatch = itemContent.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);
      const rawDesc = descMatch ? descMatch[1] : '';
      const cleanDesc = rawDesc
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\s+/g, ' ')
        .trim();

      // Extract pubDate
      const dateMatch = itemContent.match(/<pubDate>(.*?)<\/pubDate>/i);
      const datePosted = dateMatch ? new Date(dateMatch[1]).toISOString() : new Date().toISOString();

      // Skills extraction
      const skills: string[] = [];
      const skillKeywords = [
        'Java', 'Spring Boot', 'TypeScript', 'JavaScript', 'React', 'Angular',
        'Node.js', 'Python', 'Go', 'Rust', 'Ruby', 'PHP', 'PostgreSQL', 'MySQL',
        'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'Linux', 'Microservices'
      ];
      const combinedText = `${title} ${cleanDesc}`.toLowerCase();
      for (const kw of skillKeywords) {
        if (new RegExp(`\\b${kw}\\b`, 'i').test(combinedText)) {
          skills.push(kw);
        }
      }
      if (skills.length === 0) {
        skills.push('Backend Engineering');
      }

      vacancies.push({
        sourceKey: this.key,
        title,
        employer,
        location: 'Remote',
        workArrangement: 'remote',
        employmentType: 'full-time',
        url,
        description: cleanDesc.slice(0, 500) || `${title} at ${employer}`,
        skills: skills.slice(0, 8),
        requiredQualifications: [],
        applicationRoute: 'official form',
        datePosted,
      });
    }

    return vacancies;
  }
}
