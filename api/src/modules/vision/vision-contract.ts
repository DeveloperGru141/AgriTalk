import { z } from 'zod';
import { cropSchema } from '../crops/crop-capabilities';

// Crop recognition is limited to the active three-crop prototype. Model output
// is marked experimental and cannot be represented as an approved diagnosis.
export const visionCropSchema = cropSchema;
export const imageMediaTypeSchema = z.enum(['image/jpeg', 'image/png', 'image/webp']);
export const visionRequestMetadataSchema = z.object({
  contractVersion: z.literal('1'),
  requestId: z.uuid(),
  crop: visionCropSchema,
  imageSha256: z.string().regex(/^[a-fA-F0-9]{64}$/),
}).strict();

const modelIdentitySchema = z.object({
  modelId: z.string().min(2).max(120),
  version: z.string().min(1).max(80),
  stage: z.enum(['experimental', 'evaluated', 'production_approved']),
}).strict();
const imageQualitySchema = z.object({
  status: z.enum(['acceptable', 'uncertain', 'poor']),
  reasons: z.array(z.string()).max(20),
}).strict();
const predictionSchema = z.object({
  label: z.string().min(1).max(120),
  score: z.number().min(0).max(1),
  scoreType: z.enum(['uncalibrated_model_score', 'calibrated_score']),
}).strict();

export const visionAnalysisResponseSchema = z.object({
  contractVersion: z.literal('1'),
  requestId: z.uuid(),
  status: z.enum([
    'prediction_available',
    'experimental_prediction',
    'abstained',
    'unsupported_crop',
    'poor_image_quality',
  ]),
  model: modelIdentitySchema.nullable(),
  imageQuality: imageQualitySchema,
  predictions: z.array(predictionSchema).max(10),
  limitations: z.array(z.string()).max(20),
}).strict().superRefine((response, context) => {
  if (response.status === 'prediction_available' || response.status === 'experimental_prediction') {
    const expectedStage = response.status === 'prediction_available' ? 'production_approved' : 'experimental';
    if (!response.model || response.model.stage !== expectedStage) {
      context.addIssue({ code: 'custom', message: `Predictions require a ${expectedStage} model.` });
    }
    if (response.imageQuality.status !== 'acceptable') {
      context.addIssue({ code: 'custom', message: 'Predictions require acceptable image quality.' });
    }
    if (response.predictions.length === 0) {
      context.addIssue({ code: 'custom', message: 'prediction_available requires predictions.' });
    }
    if (response.status === 'experimental_prediction' && response.limitations.length === 0) {
      context.addIssue({ code: 'custom', message: 'Experimental predictions require an explicit limitation.' });
    }
  } else {
    if (response.predictions.length > 0) {
      context.addIssue({ code: 'custom', message: 'Non-prediction outcomes cannot include predictions.' });
    }
    if (response.limitations.length === 0) {
      context.addIssue({ code: 'custom', message: 'Non-prediction outcomes require a limitation.' });
    }
  }
  if (response.status === 'poor_image_quality' && response.imageQuality.status !== 'poor') {
    context.addIssue({ code: 'custom', message: 'poor_image_quality requires poor image quality metadata.' });
  }
});

export const visionErrorResponseSchema = z.object({
  contractVersion: z.literal('1'),
  requestId: z.uuid().nullable(),
  error: z.enum([
    'unauthorized',
    'invalid_request',
    'unsupported_media_type',
    'image_too_large',
    'image_integrity_failed',
    'model_unavailable',
    'inference_failed',
    'rate_limited',
  ]),
}).strict();

export type VisionRequestMetadata = z.infer<typeof visionRequestMetadataSchema>;
export type VisionAnalysisResponse = z.infer<typeof visionAnalysisResponseSchema>;
