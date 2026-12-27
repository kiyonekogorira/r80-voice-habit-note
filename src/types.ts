export interface R80Pattern {
  id: number;
  category: string;
  title: string;
  guide: string;
  isCustom: boolean;
}

export interface PatternCandidate {
  patternId: number | null;
  category: string;
  title: string;
  guide: string;
  probability: number;
}

export interface DecisionCheckResult {
  probability: number;
  confidence: number;
  passed: boolean;
}

export interface DecisionRubricResult {
  score: number;
  maxScore: number;
  normalized: number;
  confidence: number;
  topLevelLabel: string;
  probabilities: Record<string, number>;
}

export interface DecisionEvaluation {
  evaluatedAt: string;
  category: {
    choice: string;
    confidence: number;
    probabilities: Record<string, number>;
  };
  pattern: {
    topCandidates: PatternCandidate[];
    confidence: number;
    suggestNewPattern: boolean;
  };
  checks: {
    hasReason: DecisionCheckResult;
    isOwnWords: DecisionCheckResult;
    fitsSelectedPattern?: DecisionCheckResult;
  };
  rubric: {
    r80Quality: DecisionRubricResult;
    specificity: DecisionRubricResult;
  };
}

export type ReframeType = 'discovery' | 'growth' | 'care';

export type PreviewAudience = 'all' | 'kids' | 'general' | 'senior';

export interface PreviewCard {
  key: string;
  category: string;
  title: string;
  lens: string;
  scene: string;
  reframing: ReframeType;
  audience?: Exclude<PreviewAudience, 'all'>;
  guide: string;
  connectors: string[];
  r80WithConnectors: string;
  connectorNotes: string[];
  isCustom?: boolean;
}

export interface R80Log {
  id: number;
  dateKey: string; // YYYY-MM-DD
  time: string; // HH:mm
  isOrganized: boolean;
  isPreview?: boolean;
  previewCardKey?: string;
  patternId: number | null;
  category: string;
  title: string;
  guide: string;
  tags: string[];
  rawText: string;
  r80Text: string;
  length: number;
  editedAt?: string;
  decision?: DecisionEvaluation;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  favorites: number[];
  customPatterns: R80Pattern[];
  customPreviewCards?: PreviewCard[];
  logs: R80Log[];
}

export interface AiImportResult {
  isNew?: boolean;
  category: string;
  title: string;
  guide?: string;
  r80: string;
}

export type TextScale = 'normal' | 'large' | 'xlarge' | 'xxlarge';

export type AiTargetApp = 'gemini' | 'chatgpt' | 'claude' | 'none';

export interface AppSettings {
  aiDecisionEnabled: boolean;
  largeText: boolean;
  textScale?: TextScale;
  simpleMode: boolean;
  aiTargetApp?: AiTargetApp;
}

export interface PendingRestoreData {
  fileName: string;
  exportedAt: string | null;
  favorites: number[];
  customPatterns: R80Pattern[];
  customPreviewCards: PreviewCard[];
  logs: R80Log[];
}

export type CharCountState = 'empty' | 'short' | 'optimal' | 'over';
