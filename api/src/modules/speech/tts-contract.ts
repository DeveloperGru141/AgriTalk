import { z } from 'zod';

export const speechLanguageSchema = z.enum(['nigerian_english', 'pidgin']);
export type SpeechLanguage = z.infer<typeof speechLanguageSchema>;

export const speechRequestSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  language: speechLanguageSchema,
}).strict();
export type SpeechRequest = z.infer<typeof speechRequestSchema>;

export interface SpeechAudio {
  contentType: 'audio/mpeg';
  bytes: Uint8Array;
  provider: 'yarngpt' | 'azure_speech';
  language: SpeechLanguage;
  voiceId: string;
}

export interface TextToSpeechProvider {
  synthesize(request: SpeechRequest): Promise<SpeechAudio>;
}
