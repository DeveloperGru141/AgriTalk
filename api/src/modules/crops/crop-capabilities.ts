import { z } from 'zod';

export const cropIds = ['cassava', 'maize', 'pepper'] as const;
export const cropSchema = z.enum(cropIds);
export type CropId = z.infer<typeof cropSchema>;

export type CropCapability = {
  investigation_supported: true;
  image_analysis_available: true;
  evidence_coverage: 'unavailable';
  diagnostic_confidence_policy: 'no_diagnosis_without_approved_evidence';
  initial_ml_candidate: boolean;
};

export const cropCapabilities: Record<CropId, CropCapability> = {
  maize: {
    investigation_supported: true,
    image_analysis_available: true,
    evidence_coverage: 'unavailable',
    diagnostic_confidence_policy: 'no_diagnosis_without_approved_evidence',
    initial_ml_candidate: true,
  },
  cassava: {
    investigation_supported: true,
    image_analysis_available: true,
    evidence_coverage: 'unavailable',
    diagnostic_confidence_policy: 'no_diagnosis_without_approved_evidence',
    initial_ml_candidate: true,
  },
  pepper: {
    investigation_supported: true,
    image_analysis_available: true,
    evidence_coverage: 'unavailable',
    diagnostic_confidence_policy: 'no_diagnosis_without_approved_evidence',
    initial_ml_candidate: true,
  },
};

export const cropVocabulary = cropIds.join(', ');
