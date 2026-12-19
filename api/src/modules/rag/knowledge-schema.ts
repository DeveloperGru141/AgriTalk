import { z } from 'zod';
import { cropSchema } from '../crops/crop-capabilities';

export const targetCropSchema = cropSchema;
export type TargetCrop = z.infer<typeof targetCropSchema>;

export const knowledgeSourceSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(3).max(300),
  publisher: z.string().trim().min(2).max(200),
  author: z.string().trim().min(2).max(300).optional(),
  canonicalUrl: z.url(),
  publishedAt: z.iso.date().optional(),
  retrievedAt: z.iso.datetime(),
  version: z.string().trim().min(1).max(80).default('1'),
  crops: z.array(targetCropSchema).min(1),
  conditions: z.array(z.string().trim().min(2).max(100)),
  regions: z.array(z.string().trim().min(2).max(100)),
  managementCategories: z.array(z.string().trim().min(2).max(100)).default([]),
  licenseName: z.string().trim().min(2).max(200).optional(),
  licenseUrl: z.url().optional(),
  reuseEvidence: z.string().trim().min(3).max(500).optional(),
  reuseStatus: z.enum(['open', 'permission_granted', 'unknown', 'restricted']),
  reviewStatus: z.enum(['discovered', 'under_review', 'approved', 'rejected', 'archived']),
  reviewedBy: z.string().trim().min(2).optional(),
  reviewedAt: z.iso.datetime().optional(),
}).superRefine((source, context) => {
  if (source.reviewStatus === 'approved') {
    if (!source.reviewedBy || !source.reviewedAt) {
      context.addIssue({ code: 'custom', message: 'Approved sources require reviewer and review date.' });
    }
    if (!source.licenseName || !source.reuseEvidence) {
      context.addIssue({ code: 'custom', message: 'Approved sources require recorded license and reuse evidence.' });
    }
    if (!['open', 'permission_granted'].includes(source.reuseStatus)) {
      context.addIssue({ code: 'custom', message: 'Approved sources require cleared reuse terms.' });
    }
  }
});

export type KnowledgeSource = z.infer<typeof knowledgeSourceSchema>;

export const knowledgeChunkSchema = z.object({
  id: z.uuid(),
  sourceId: z.uuid(),
  text: z.string().trim().min(20).max(12000),
  section: z.string().trim().max(300).optional(),
  page: z.number().int().positive().optional(),
  crops: z.array(targetCropSchema).min(1),
  conditions: z.array(z.string().trim().min(2).max(100)),
  regions: z.array(z.string().trim().min(2).max(100)),
});

export type KnowledgeChunk = z.infer<typeof knowledgeChunkSchema>;
