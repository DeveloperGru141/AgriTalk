import { describe, expect, it } from 'vitest';

import {
  visionAnalysisResponseSchema,
  visionErrorResponseSchema,
  visionRequestMetadataSchema,
} from './vision-contract';

const requestId = 'b5a8732e-64b4-4e32-9e48-04028cae20f2';
const validResponse = {
  contractVersion: '1',
  requestId,
  status: 'prediction_available',
  model: { modelId: 'cassava-leaf-model', version: '0.1.0', stage: 'production_approved' },
  imageQuality: { status: 'acceptable', reasons: [] },
  predictions: [{ label: 'cassava_mosaic_disease', score: 0.73, scoreType: 'uncalibrated_model_score' }],
  limitations: [],
};

describe('vision service wire contract v1', () => {
  it('validates request metadata and rejects crops outside the ML baseline scope', () => {
    expect(visionRequestMetadataSchema.safeParse({
      contractVersion: '1', requestId, crop: 'cassava', imageSha256: 'a'.repeat(64),
    }).success).toBe(true);
    expect(visionRequestMetadataSchema.safeParse({
      contractVersion: '1', requestId, crop: 'tomato', imageSha256: 'a'.repeat(64),
    }).success).toBe(false);
    expect(visionRequestMetadataSchema.safeParse({
      contractVersion: '1', requestId, crop: 'maize', imageSha256: 'bad-hash',
    }).success).toBe(false);
  });

  it('allows predictions only for production-approved model and acceptable image quality', () => {
    expect(visionAnalysisResponseSchema.safeParse(validResponse).success).toBe(true);
    expect(visionAnalysisResponseSchema.safeParse({
      ...validResponse,
      model: { ...validResponse.model, stage: 'evaluated' },
    }).success).toBe(false);
    expect(visionAnalysisResponseSchema.safeParse({
      ...validResponse,
      imageQuality: { status: 'uncertain', reasons: ['blur'] },
    }).success).toBe(false);
  });

  it('requires explicit abstention reasons and excludes predictions from non-prediction outcomes', () => {
    const abstained = {
      ...validResponse,
      status: 'abstained',
      model: { ...validResponse.model, stage: 'evaluated' },
      imageQuality: { status: 'uncertain', reasons: ['low contrast'] },
      predictions: [],
      limitations: ['The image does not support a reliable prediction.'],
    };
    expect(visionAnalysisResponseSchema.safeParse(abstained).success).toBe(true);
    expect(visionAnalysisResponseSchema.safeParse({ ...abstained, predictions: validResponse.predictions }).success).toBe(false);
    expect(visionAnalysisResponseSchema.safeParse({ ...abstained, limitations: [] }).success).toBe(false);
  });

  it('validates safe error responses', () => {
    expect(visionErrorResponseSchema.safeParse({
      contractVersion: '1', requestId, error: 'model_unavailable',
    }).success).toBe(true);
    expect(visionErrorResponseSchema.safeParse({
      contractVersion: '2', requestId, error: 'model_unavailable',
    }).success).toBe(false);
  });
});
