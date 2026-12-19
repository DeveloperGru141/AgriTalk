import { describe, expect, it } from 'vitest';

import { agentInputSchema } from '../agent/agent-harness';
import { cropSchema, cropIds, cropCapabilities } from './crop-capabilities';
import { cropSchema as profileCropSchema } from '../profiles/profile-schema';
import { targetCropSchema } from '../rag/knowledge-schema';
import { visionCropSchema } from '../vision/vision-contract';

describe('canonical crop capability registry', () => {
  it('keeps onboarding, agent, RAG, and vision contracts aligned to the three MVP crops', () => {
    const schemas = [cropSchema, profileCropSchema, targetCropSchema, visionCropSchema];
    for (const crop of cropIds) {
      expect(cropCapabilities[crop].investigation_supported).toBe(true);
      for (const schema of schemas) expect(schema.safeParse(crop).success).toBe(true);
      expect(agentInputSchema.safeParse({ crop, language: 'english', message: 'Help me inspect this crop.' }).success)
        .toBe(true);
    }
    expect(cropIds).toEqual(['cassava', 'maize', 'pepper']);
  });

  it('exposes only the experimental image path and keeps evidence coverage honest', () => {
    for (const crop of cropIds) {
      expect(cropCapabilities[crop]).toMatchObject({
        image_analysis_available: true,
        evidence_coverage: 'unavailable',
        diagnostic_confidence_policy: 'no_diagnosis_without_approved_evidence',
      });
    }
    expect(Object.values(cropCapabilities).filter((capability) => capability.initial_ml_candidate)).toHaveLength(3);
  });

  it('rejects crop names outside the farmer-facing vocabulary', () => {
    expect(cropSchema.safeParse('plantain').success).toBe(false);
  });
});
