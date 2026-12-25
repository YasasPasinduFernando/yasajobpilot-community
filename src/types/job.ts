export type WorkArrangement = 'remote' | 'hybrid' | 'onsite' | 'unknown';
export type EmploymentType = 'full-time' | 'part-time' | 'contract' | 'internship' | 'unknown';
export type SeniorityLevel = 'junior' | 'mid' | 'senior' | 'lead' | 'unknown';
export type ApplicationRoute = 'email' | 'official form' | 'external ATS' | 'manual/LinkedIn' | 'unknown' | 'closed';
export type JobStatus = 'new' | 'shortlisted' | 'ignored' | 'applied' | 'closed';

export interface Job {
  id: string;
  title: string;
  employer: string;
  location?: string;
  work_arrangement: WorkArrangement;
  employment_type: EmploymentType;
  description?: string;
  required_qualifications?: string[];
  preferred_qualifications?: string[];
  skills?: string[];
  seniority?: SeniorityLevel;
  date_posted?: string;
  deadline?: string;
  salary?: string;
  application_route: ApplicationRoute;
  application_url?: string;
  contact_email?: string;
  canonical_url: string;
  fingerprint: string;
  status: JobStatus;
  created_at?: string;
  updated_at?: string;
}

export interface ComponentScores {
  skills: number;           // max 35
  experience: number;       // max 20
  titleAlignment: number;   // max 15
  location: number;         // max 10
  qualification: number;    // max 10
  freshness: number;        // max 5
  routeConfidence: number;  // max 5
}

export interface FitScoreResult {
  score: number; // 0 to 100
  confidence: number; // 0.0 to 1.0
  excluded?: boolean;
  exclusionReason?: string;
  componentScores: ComponentScores;
  matchedRequirements: string[];
  missingRequirements: string[];
  unknowns: string[];
  reasons: string[];
}
