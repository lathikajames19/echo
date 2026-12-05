export type SourceType =
  | 'meeting'
  | 'email'
  | 'document'
  | 'discussion'
  | 'problem_solution'
  | 'decision'
  | 'report';

export interface User {
  id: string;
  org_id: string;
  name: string;
  email: string;
  role: 'admin' | 'architect' | 'member';
  department: string;
  title: string;
  avatar_url: string;
  created_at: string;
}

export interface Organization {
  id: string;
  name: string;
  domain: string;
  industry: string;
  created_at: string;
}

export interface KnowledgeRecord {
  id: string;
  org_id: string;
  title: string;
  content: string;
  source_type: SourceType;
  author: string;
  author_id: string;
  department: string;
  project: string;
  project_id: string;
  created_date: string;
  updated_date: string;
  keywords: string[];
  extracted_entities: string[];
  related_record_ids: string[];
  importance_score: number;
  historical_context: string;
}

export interface RankedSearchResult {
  record: KnowledgeRecord;
  score: number;
  semanticScore: number;
  keywordScore: number;
  matchedTerms: string[];
}

export interface StructuredRagAnswer {
  insufficient_evidence: boolean;
  rewritten_query: string;
  direct_answer: string;
  historical_context: string;
  supporting_evidence: string[];
  source_documents: Array<{
    id: string;
    title: string;
    source_type: string;
    project: string;
    relevance: number;
  }>;
  related_meetings: Array<{ id: string; title: string; date: string }>;
  related_emails: Array<{ id: string; title: string; date: string }>;
  important_decisions: Array<{ id: string; title: string; summary: string }>;
  people_involved: string[];
  timeline_of_events: Array<{ date: string; record_id: string; event: string }>;
  relevant_recommendations: string[];
}

export interface DecisionRecord {
  id: string;
  org_id: string;
  record_id: string;
  title: string;
  project_id: string;
  project: string;
  decided_at: string;
  participants: string[];
  trigger_problem: string;
  alternatives_discussed: string[];
  selected_option: string;
  rationale: string;
  expected_outcomes: string;
  implementation_result: string;
  status: string;
  source_chain_ids: string[];
  source_chain?: KnowledgeRecord[];
}

export interface ProjectSummary {
  id: string;
  org_id: string;
  name: string;
  code: string;
  department: string;
  lead_id: string;
  status: string;
  start_date: string;
  summary: string;
  tech_stack: string[];
  lead: { name: string; role: string };
  record_count: number;
  meeting_count: number;
  decision_count: number;
  incident_count: number;
}

export interface AiInsight {
  id: string;
  title: string;
  category: string;
  impact_level: 'high' | 'medium' | 'low';
  explanation: string;
  supporting_evidence: string[];
  related_record_ids: string[];
  suggested_action: string;
  is_ai_generated: boolean;
  created_at: string;
}

export const SOURCE_TYPE_LABELS: Record<string, string> = {
  meeting: 'Meeting Minutes',
  email: 'Email Thread',
  document: 'Project Document',
  discussion: 'Tech Discussion',
  problem_solution: 'Problem & Solution',
  decision: 'Architecture Decision',
  report: 'Project Report',
};

export function formatSourceType(t: string): string {
  return SOURCE_TYPE_LABELS[t] || t.replace(/_/g, ' ');
}

export function formatDate(iso: string): string {
  if (!iso) return '—';
  return iso.slice(0, 10);
}
