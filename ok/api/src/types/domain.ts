export type PreferredLanguage = 'pidgin' | 'english';

export type Crop = 'maize' | 'cassava' | 'tomato' | 'rice' | 'yam' | 'pepper';

export type InvestigationStatus =
  | 'investigating'
  | 'needs_more_information'
  | 'assessment_ready'
  | 'escalated';

export interface InvestigationState {
  sessionId: string;
  crop?: Crop;
  status: InvestigationStatus;
  evidence: Array<{ kind: 'farmer_report' | 'image' | 'profile' | 'source'; summary: string }>;
  nextQuestion?: string;
}
