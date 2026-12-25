export interface UserProfile {
  id: string;
  display_name: string;
  contact_email: string;
  phone?: string;
  location?: string;
  portfolio_url?: string;
  linkedin_url?: string;
  github_url?: string;
  target_roles: string[];
  work_preferences: {
    remote?: boolean;
    hybrid?: boolean;
    onsite?: boolean;
    relocation?: boolean;
    work_authorization?: string;
    salary_expectation?: string;
  };
  profile_version: number;
  created_at?: string;
  updated_at?: string;
}

export type FactState = 'unverified' | 'user-confirmed' | 'rejected';
export type FactCategory =
  | 'skill'
  | 'technical_skill'
  | 'experience'
  | 'employment'
  | 'responsibility'
  | 'project'
  | 'education'
  | 'certification'
  | 'award'
  | 'domain_knowledge'
  | 'preference';

export type PrivacyClassification = 'public' | 'internal-portfolio' | 'confidential-sanitized';

export interface ProfileFact {
  id: string;
  category: FactCategory;
  claim_text: string;
  evidence_url?: string;
  evidence_snippet?: string;
  source_path?: string;
  source_locator?: string;
  state: FactState;
  confidence: number;
  privacy_classification?: PrivacyClassification;
  can_use_in_cv?: boolean;
  can_use_in_cover_letter?: boolean;
  can_use_in_recruiter_email?: boolean;
  can_use_in_application_form?: boolean;
  user_notes?: string;
  last_reviewed_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Skill {
  id: string;
  name: string;
  category?: string;
  aliases: string[];
}
