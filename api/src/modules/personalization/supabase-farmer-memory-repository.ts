import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  farmerMemorySchema,
  memoryContentHash,
  type FarmerMemory,
  type FarmerMemoryContextRecord,
  type FarmerMemoryRepository,
  type FarmerMemorySuggestion,
} from './farmer-memory';

type MemoryClient = Pick<SupabaseClient, 'from'>;

export class SupabaseFarmerMemoryRepository implements FarmerMemoryRepository {
  constructor(private readonly client: MemoryClient) {}

  async list(farmerId: string): Promise<FarmerMemory[]> {
    const { data, error } = await this.client.from('farmer_memories')
      .select('id,category,content,status,source_case_id,created_at,confirmed_at')
      .eq('user_id', farmerId)
      .in('status', ['pending', 'confirmed'])
      .order('created_at', { ascending: false })
      .limit(50);
    if (error || !Array.isArray(data)) throw new FarmerMemoryUnavailableError();
    return data.flatMap((record) => {
      const parsed = farmerMemorySchema.safeParse({
        id: record.id,
        category: record.category,
        content: record.content,
        status: record.status,
        sourceCaseId: record.source_case_id,
        createdAt: record.created_at,
        confirmedAt: record.confirmed_at,
      });
      return parsed.success ? [parsed.data] : [];
    });
  }

  async loadConfirmed(farmerId: string): Promise<FarmerMemoryContextRecord[]> {
    const { data, error } = await this.client.from('farmer_memories')
      .select('user_id,category,content,status')
      .eq('user_id', farmerId)
      .eq('status', 'confirmed')
      .order('confirmed_at', { ascending: false })
      .limit(12);
    if (error || !Array.isArray(data)) throw new FarmerMemoryUnavailableError();
    return data.flatMap((record) => typeof record.user_id === 'string' && typeof record.category === 'string'
      && typeof record.content === 'string' && typeof record.status === 'string'
      ? [{ userId: record.user_id, category: record.category as FarmerMemory['category'], content: record.content, status: record.status as FarmerMemory['status'] }]
      : []);
  }

  async propose(farmerId: string, caseId: string, suggestions: FarmerMemorySuggestion[]): Promise<void> {
    if (suggestions.length === 0) return;
    const rows = suggestions.map((suggestion) => ({
      user_id: farmerId,
      category: suggestion.category,
      content: suggestion.content,
      content_sha256: memoryContentHash(suggestion.category, suggestion.content),
      source_case_id: caseId,
      status: 'pending',
    }));
    const { error } = await this.client.from('farmer_memories')
      .upsert(rows, { onConflict: 'user_id,content_sha256', ignoreDuplicates: true });
    if (error) throw new FarmerMemoryUnavailableError();
  }

  async resolve(farmerId: string, memoryId: string, decision: 'confirmed' | 'rejected'): Promise<boolean> {
    const { data, error } = await this.client.from('farmer_memories')
      .update({ status: decision, confirmed_at: decision === 'confirmed' ? new Date().toISOString() : null })
      .eq('id', memoryId)
      .eq('user_id', farmerId)
      .eq('status', 'pending')
      .select('id');
    if (error || !Array.isArray(data)) throw new FarmerMemoryUnavailableError();
    return data.length === 1;
  }

  async delete(farmerId: string, memoryId: string): Promise<boolean> {
    const { data, error } = await this.client.from('farmer_memories')
      .delete().eq('id', memoryId).eq('user_id', farmerId).select('id');
    if (error || !Array.isArray(data)) throw new FarmerMemoryUnavailableError();
    return data.length === 1;
  }
}

export class FarmerMemoryUnavailableError extends Error {
  constructor() {
    super('Farmer memory is temporarily unavailable.');
    this.name = 'FarmerMemoryUnavailableError';
  }
}

export function createAuthenticatedFarmerMemoryRepository(
  supabaseUrl: string,
  anonKey: string,
  accessToken: string,
): SupabaseFarmerMemoryRepository {
  const client = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { authorization: `Bearer ${accessToken}` } },
  });
  return new SupabaseFarmerMemoryRepository(client);
}
