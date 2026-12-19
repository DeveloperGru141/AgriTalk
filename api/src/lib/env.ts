import { z } from 'zod';

const optionalValue = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().min(1).optional(),
);

const optionalUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().url().optional(),
);

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SUPABASE_URL: optionalUrl,
  SUPABASE_ANON_KEY: optionalValue,
  SUPABASE_SERVICE_ROLE_KEY: optionalValue,
  GROQ_API_KEY: optionalValue,
  GROQ_AGENT_MODEL: optionalValue,
  GROQ_STT_MODEL: optionalValue,
  GROQ_VISION_MODEL: optionalValue,
  VISION_SERVICE_URL: optionalUrl,
  VISION_SERVICE_TOKEN: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().min(32).optional(),
  ),
  AZURE_SPEECH_KEY: optionalValue,
  AZURE_SPEECH_REGION: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().regex(/^[a-z0-9-]+$/).optional(),
  ),
  YARNGPT_API_KEY: optionalValue,
  YARNGPT_VOICE: optionalValue,
});

export type ServerEnvironment = z.infer<typeof environmentSchema>;

export function parseServerEnvironment(
  source: Record<string, string | undefined>,
): ServerEnvironment {
  const result = environmentSchema.safeParse(source);
  if (!result.success) {
    const invalidNames = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Invalid server environment configuration: ${invalidNames.join(', ')}`);
  }
  return result.data;
}

export const env = parseServerEnvironment(process.env);

export class MissingServerConfigurationError extends Error {
  constructor(name: keyof ServerEnvironment) {
    super(`Required server configuration is missing: ${name}`);
    this.name = 'MissingServerConfigurationError';
  }
}

export function requireServerValue(
  name: keyof ServerEnvironment,
  source: ServerEnvironment = env,
): string {
  const value = source[name];
  if (typeof value !== 'string' || value.length === 0) {
    throw new MissingServerConfigurationError(name);
  }
  return value;
}
