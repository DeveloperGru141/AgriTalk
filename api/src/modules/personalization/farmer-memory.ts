import { createHash } from 'node:crypto';
import { z } from 'zod';

export const farmerMemoryCategorySchema = z.enum([
  'communication_preference',
  'farm_product',
  'crop_variety',
  'farm_constraint',
  'advice_preference',
]);

export const farmerMemoryStatusSchema = z.enum(['pending', 'confirmed', 'rejected']);

export const farmerMemorySchema = z.object({
  id: z.uuid(),
  category: farmerMemoryCategorySchema,
  content: z.string().trim().min(2).max(300),
  status: farmerMemoryStatusSchema,
  sourceCaseId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  confirmedAt: z.iso.datetime().nullable(),
}).strict();

export type FarmerMemory = z.infer<typeof farmerMemorySchema>;
export type FarmerMemorySuggestion = {
  category: z.infer<typeof farmerMemoryCategorySchema>;
  content: string;
  supportingQuote: string;
};
export interface FarmerMemoryContextRecord {
  userId: string;
  category: FarmerMemory['category'];
  content: string;
  status: FarmerMemory['status'];
}

export interface FarmerMemoryRepository {
  list(farmerId: string): Promise<FarmerMemory[]>;
  loadConfirmed(farmerId: string): Promise<FarmerMemoryContextRecord[]>;
  propose(farmerId: string, caseId: string, suggestions: FarmerMemorySuggestion[]): Promise<void>;
  resolve(farmerId: string, memoryId: string, decision: 'confirmed' | 'rejected'): Promise<boolean>;
  delete(farmerId: string, memoryId: string): Promise<boolean>;
}

export function memoryContentHash(category: string, content: string): string {
  const canonical = `${category.toLowerCase().trim()}\n${content.toLocaleLowerCase().replace(/\s+/g, ' ').trim()}`;
  return createHash('sha256').update(canonical).digest('hex');
}

export function selectFarmerMemoryContext(
  expectedFarmerId: string,
  memories: FarmerMemoryContextRecord[],
  maximum = 12,
): Array<Pick<FarmerMemory, 'category' | 'content'>> {
  return memories
    .filter((memory) => memory.userId === expectedFarmerId && memory.status === 'confirmed')
    .slice(0, Math.max(0, Math.min(12, maximum)))
    .map(({ category, content }) => ({ category, content }));
}
