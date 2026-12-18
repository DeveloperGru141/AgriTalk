import { z } from 'zod';

export const targetCropSchema = z.enum(['cassava', 'maize', 'tomato', 'pepper']);
export type TargetCrop = z.infer<typeof targetCropSchema>;

export const knowledgeSourceSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(3).max(300),
  publisher: z.string().trim().min(2).max(200),
  canonicalUrl: z.url(),
  publishedAt: z.iso.date().optional(),
  retrievedAt: z.iso.datetime(),
  crops: z.array(targetCropSchema).min(1),
  conditions: z.array(z.string().trim().min(2).max(100)),
  regions: z.array(z.string().trim().min(2).max(100)),
  reuseStatus: z.enum(['open', 'permission_granted', 'unknown', 'restricted']),
  reviewStatus: z.enum(['pending_review', 'approved', 'rejected', 'superseded']),
  reviewedBy: z.string().trim().min(2).optional(),
  reviewedAt: z.iso.datetime().optional(),
}).superRefine((source, context) => {
  if (source.reviewStatus === 'approved') {
    if (!source.reviewedBy || !source.reviewedAt) {
      context.addIssue({ code: 'custom', message: 'Approved sources require reviewer and review date.' });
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
