export type PipelineStage =
  | "Sourced"
  | "Contacted"
  | "Questionnaire Completed"
  | "Interviewing"
  | "Offer";

export type SettingType = "Center" | "Home" | "School" | "Community";

export type OutreachAngle =
  | "low-burnout"
  | "comp-bonus"
  | "clinical-impact"
  | "dual-state";

export interface Candidate {
  id: string;
  npi: string | null;
  firstName: string;
  lastName: string;
  credentials: string;
  email: string;
  phone: string;
  city: string;
  state: "RI" | "MA";
  zip: string;
  source: string;
  stage: PipelineStage;
  licenseNumber: string;
  taxonomy: string;
  bacbActive: boolean;
  riLba: boolean;
  maLaba: boolean;
  enriched: boolean;
  commuteZone: string;
  estimatedDriveMiles: number;
  settingMatch: SettingType[];
  employmentPreference: "Full-Time" | "Part-Time" | "Flexible";
  expectedComp: string;
  yearsExperience: number;
  rbtSupervisionExp: number;
  ageGroups: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface HistoricalBCBA {
  id: string;
  anonCode: string;
  state: "RI" | "MA";
  region: string;
  tenureMonths: number;
  billableHoursWk: number;
  billableUtilizationPct: number;
  employmentType: "Full-Time" | "Part-Time";
  compRate: number;
  signOnBonus: number;
  costPerBillableHour: number;
  rbtRetentionPct: number;
  avgDriveMiles: number;
  settingPreference: "Center" | "Home" | "School" | "Hybrid";
  dualLicensed: boolean;
  performanceTier: "Top Quartile" | "Core Performer" | "Early Churn";
  active: boolean;
}

export interface ScoringWeights {
  retentionSimilarity: number;
  costEfficiency: number;
  territoryFit: number;
  dualLicensure: number;
}

export interface ScoreFactor {
  key: keyof ScoringWeights;
  label: string;
  rawScore: number;
  weight: number;
  weightedContribution: number;
  explanation: string;
  benchmarkComparison: string;
}

export interface CandidateScoreBreakdown {
  candidateId: string;
  overallScore: number;
  predictedTenureMonths: number;
  costEffectivenessTier: "High Efficiency" | "Balanced" | "Watch";
  speedToBillDays: number;
  factors: ScoreFactor[];
  eeocNotice: string;
}

export interface CandidateWithScore extends Candidate {
  score: CandidateScoreBreakdown;
}

export interface OutreachMessage {
  id: string;
  candidateId: string;
  candidateName?: string;
  candidateState?: string;
  channel: "Email" | "LinkedIn DM" | "Opt-In SMS";
  subject: string;
  body: string;
  status: "Pending Approval" | "Approved" | "Sent";
  createdAt: string;
  sentAt: string | null;
}

export interface TimelineEvent {
  id: string;
  candidateId: string;
  eventType: string;
  summary: string;
  createdAt: string;
}

export type RubricCategoryKey =
  | "clinical"
  | "supervision"
  | "territory"
  | "compensation"
  | "retention";

export interface PrepQuestion {
  id: string;
  category: RubricCategoryKey;
  categoryLabel: string;
  question: string;
  strongAnswer: string;
  redFlags: string;
}

export interface RubricCategoryScore {
  category: RubricCategoryKey;
  label: string;
  score: number; // 1-5
  confidence: "High" | "Medium" | "Low";
  confidencePct: number; // 0-100
  evidence: string;
  evidenceSnippet?: string;
}

export interface TaggedFollowUpProbe {
  tag: "Verify Red Flag" | "Dig Deeper" | "Close Candidate";
  question: string;
  reason: string;
}

export interface LiveRubricSnapshot {
  categories: RubricCategoryScore[];
  detectedStrengths: string[];
  detectedRedFlags: string[];
  suggestedFollowUps: string[];
  taggedProbes?: TaggedFollowUpProbe[];
  talkRatio?: {
    recruiterPct: number;
    candidatePct: number;
  };
  greenFlagCount?: number;
  riskSignalCount?: number;
  gradedAt: string;
  mode: "live-ai" | "demo";
}

export interface OverrideEntry {
  category: string;
  originalScore: number;
  overriddenScore: number;
  reason: string;
  recruiterName: string;
  timestamp: string;
}

export interface RiskMitigationItem {
  risk: string;
  mitigation: string;
}

export interface PostInterviewScorecard {
  overallScore: number;
  recommendation: "Strong Hire" | "Hire" | "Hold" | "Pass";
  predicted12MoRetentionPct: number;
  recommendedCompPackage: string;
  predictedTenureTier: string;
  costEffectivenessTier: string;
  compBandFit: string;
  executiveSummary: string;
  keyStrengths: string[];
  keyRisks: string[];
  risksWithMitigations?: RiskMitigationItem[];
  onboardingPlan: {
    phase: string;
    focus: string;
  }[];
  generatedAt: string;
  mode: "live-ai" | "demo";
}

export interface InterviewRecord {
  id: string;
  candidateId: string;
  status: "Scheduled" | "In Progress" | "Completed";
  prepGuide: PrepQuestion[];
  liveTranscript: string;
  liveRubric: LiveRubricSnapshot | null;
  scorecard: PostInterviewScorecard | null;
  overrides: Record<string, OverrideEntry>;
  updatedAt: string;
}

export interface NpiPractitioner {
  npi: string;
  firstName: string;
  lastName: string;
  credentials: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  licenseNumber: string;
  taxonomy: string;
  alreadyImported?: boolean;
}
