export interface DiscoveredVacancy {
  externalId?: string;
  sourceKey: string;
  title: string;
  employer: string;
  location?: string;
  workArrangement: 'remote' | 'hybrid' | 'onsite' | 'unknown';
  employmentType: 'full-time' | 'part-time' | 'contract' | 'internship' | 'unknown';
  url: string;
  description: string;
  skills: string[];
  requiredQualifications: string[];
  contactEmail?: string;
  applicationRoute: 'email' | 'official form' | 'external ATS' | 'manual/LinkedIn' | 'unknown';
  datePosted?: string;
  deadline?: string;
}

export interface SourceAdapter {
  key: string;
  label: string;
  baseUrl: string;
  fetchVacancies: (limit?: number) => Promise<DiscoveredVacancy[]>;
}

export interface DiscoveryRunResult {
  sourceKey: string;
  itemsFound: number;
  itemsImported: number;
  itemsUpdated: number;
  duplicatesSkipped: number;
  error?: string;
}
