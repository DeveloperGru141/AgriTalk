import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import type { KnowledgeRepository } from '../rag/retriever';
import type { FarmerProfileRecord, ProfileRepository } from '../profiles/profile-service';
import { z } from 'zod';
import { AgentHarness, agentInputSchema, type AgentConversationMessage, type AgentModel } from './agent-harness';
import type { AgentRequestRateLimiter } from './agent-rate-limiter';
import type { DiagnosisCaseRepository } from './diagnosis-case-repository';
import type { FarmerMemoryRepository } from '../personalization/farmer-memory';
import { selectFarmerMemoryContext } from '../personalization/farmer-memory';

const maximumBodyBytes = 32 * 1024;

export interface AgentDependencies {
  knowledgeRepository(accessToken: string): KnowledgeRepository;
  rateLimiter(accessToken: string): AgentRequestRateLimiter;
  profileRepository(accessToken: string): ProfileRepository;
  caseRepository(accessToken: string): DiagnosisCaseRepository;
  memoryRepository?(accessToken: string): FarmerMemoryRepository;
}

export function createAgentHandlers(
  authenticator: RequestAuthenticator,
  model: AgentModel,
  dependencies: AgentDependencies,
) {
  return {
    async investigate(request: Request): Promise<Response> {
      let authenticatedFarmer: { id: string } | null;
      try {
        authenticatedFarmer = await authenticator.authenticate(request);
        if (!authenticatedFarmer) return jsonError(401, 'unauthenticated');
      } catch {
        return jsonError(503, 'authentication_unavailable');
      }

      const token = request.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
      if (!token) return jsonError(401, 'unauthenticated');

      const body = await readBoundedJson(request);
      if ('error' in body) return jsonError(body.error.status, body.error.code);
      const requestSchema = agentInputSchema.omit({ language: true, region: true, history: true })
        .omit({ memories: true })
        .extend({ language: agentInputSchema.shape.language.optional(), caseId: z.uuid().optional() }).strict();
      const parsed = requestSchema.safeParse(body.value);
      if (!parsed.success) return jsonError(400, 'invalid_agent_request');

      let limiter: AgentRequestRateLimiter;
      let repository: KnowledgeRepository;
      let profileRepository: ProfileRepository;
      let caseRepository: DiagnosisCaseRepository;
      let memoryRepository: FarmerMemoryRepository | undefined;
      try {
        limiter = dependencies.rateLimiter(token);
        repository = dependencies.knowledgeRepository(token);
        profileRepository = dependencies.profileRepository(token);
        caseRepository = dependencies.caseRepository(token);
        memoryRepository = dependencies.memoryRepository?.(token);
      } catch {
        return jsonError(503, 'agent_dependencies_unavailable');
      }

      let profile: FarmerProfileRecord | null;
      try {
        profile = await profileRepository.findByFarmerId(authenticatedFarmer.id);
      } catch {
        return jsonError(503, 'farmer_context_unavailable');
      }
      if (!profile) return jsonError(409, 'onboarding_required');
      if (!profile.crops.includes(parsed.data.crop)) return jsonError(403, 'crop_not_in_farmer_profile');

      let memories;
      try {
        memories = memoryRepository
          ? selectFarmerMemoryContext(authenticatedFarmer.id, await memoryRepository.loadConfirmed(authenticatedFarmer.id))
          : [];
      } catch {
        return jsonError(503, 'farmer_memory_unavailable');
      }

      try {
        if (!(await limiter.consume())) return jsonError(429, 'agent_rate_limited');
      } catch {
        return jsonError(503, 'agent_rate_limit_unavailable');
      }

      let history: AgentConversationMessage[] = [];
      if (parsed.data.caseId) {
        try {
          const savedHistory = await caseRepository.loadHistory(parsed.data.caseId, parsed.data.crop);
          if (!savedHistory) return jsonError(404, 'diagnosis_case_not_found');
          history = savedHistory;
        } catch {
          return jsonError(503, 'diagnosis_case_unavailable');
        }
      }

      try {
        const language = parsed.data.language ?? profile.preferredLanguage;
        const { caseId: _caseId, ...agentRequest } = parsed.data;
        const result = await new AgentHarness(model, repository).investigate({
          ...agentRequest,
          language,
          history,
          memories,
          ...(profile.state ? { region: profile.state } : {}),
        });
        const caseId = await caseRepository.appendTurn({
          ...(parsed.data.caseId ? { caseId: parsed.data.caseId } : {}),
          crop: parsed.data.crop,
          language,
          farmerMessage: parsed.data.message,
          result,
        });
        await memoryRepository?.propose(authenticatedFarmer.id, caseId, result.memorySuggestions);
        return Response.json({ caseId, result }, { headers: { 'cache-control': 'no-store' } });
      } catch {
        return jsonError(503, 'agent_or_case_storage_unavailable');
      }
    },
  };
}

async function readBoundedJson(request: Request): Promise<
  | { value: unknown }
  | { error: { status: number; code: string } }
> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return { error: { status: 415, code: 'unsupported_media_type' } };
  }
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maximumBodyBytes) {
    return { error: { status: 413, code: 'request_too_large' } };
  }
  if (!request.body) return { error: { status: 400, code: 'invalid_json' } };

  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maximumBodyBytes) {
        await reader.cancel();
        return { error: { status: 413, code: 'request_too_large' } };
      }
      parts.push(value);
    }
  } catch {
    return { error: { status: 400, code: 'invalid_json' } };
  }

  const joined = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.byteLength;
  }
  try {
    return { value: JSON.parse(new TextDecoder().decode(joined)) as unknown };
  } catch {
    return { error: { status: 400, code: 'invalid_json' } };
  }
}

function jsonError(status: number, code: string): Response {
  return Response.json({ error: { code } }, { status, headers: { 'cache-control': 'no-store' } });
}
