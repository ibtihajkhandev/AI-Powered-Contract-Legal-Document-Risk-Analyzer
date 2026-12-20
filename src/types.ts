export type UserRole = 'admin' | 'user';

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  photoURL?: string;
  role: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RiskSeverity = 'Low' | 'Medium' | 'High';

export type RiskType =
  | 'Missing Clause'
  | 'High-Risk Condition'
  | 'Ambiguous Statement'
  | 'Unusual Payment Terms'
  | 'Legal Red Flag';

export interface RiskItem {
  risk_type: RiskType | string;
  title: string;
  explanation: string;
  severity: RiskSeverity;
  confidence_score: number;
}

export interface ContractAnalysis {
  contract_type: string;
  parties_involved: string[];
  effective_date: string;
  expiry_date: string;
  payment_terms: string;
  renewal_clause: string;
  confidentiality_clause: string;
  termination_clause: string;
  responsibilities: string[];
}

export interface DocumentSummary {
  executive_summary: string;
  key_obligations: string[];
  important_dates: string[];
  important_clauses: string[];
  recommended_actions: string[];
}

export interface ContractRecord {
  id: string;
  ownerId: string;
  filename: string;
  uploadedBy: string;
  uploadDate: string;
  contractType: string;
  partiesInvolved: string[];
  effectiveDate: string;
  expiryDate: string;
  paymentTerms: string;
  renewalClause: string;
  confidentialityClause: string;
  terminationClause: string;
  responsibilities: string[];
  risks: RiskItem[];
  riskScore: number;
  executiveSummary: string;
  keyObligations: string[];
  importantDates: string[];
  importantClauses: string[];
  recommendedActions: string[];
  rawText: string;
  chunkCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SearchSource {
  chunk_index: number;
  similarity: number;
  excerpt: string;
}

export interface AnalyzeApiResponse {
  id: string;
  filename: string;
  uploadDate: string;
  analysis: ContractAnalysis;
  risks: RiskItem[];
  riskScore: number;
  summary: DocumentSummary;
  rawText: string;
  chunkCount: number;
}
