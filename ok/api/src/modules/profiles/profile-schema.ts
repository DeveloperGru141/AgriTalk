import { z } from 'zod';

export const preferredLanguageSchema = z.enum(['pidgin', 'english']);
export const cropSchema = z.enum([
  'maize',
  'cassava',
  'tomato',
  'rice',
  'yam',
  'pepper',
]);

const optionalText = z
  .string()
  .trim()
  .max(120)
  .transform((value) => (value.length === 0 ? undefined : value))
  .optional();

export const onboardingProfileSchema = z.object({
  preferredLanguage: preferredLanguageSchema,
  crops: z.array(cropSchema).max(6).default([]),
  state: optionalText,
  lga: optionalText,
}).strict().superRefine((profile, context) => {
  if (new Set(profile.crops).size !== profile.crops.length) {
    context.addIssue({ code: 'custom', path: ['crops'], message: 'Crop selections must be unique.' });
  }
});

export type OnboardingProfileInput = z.infer<typeof onboardingProfileSchema>;

export const farmerProfileResponseSchema = onboardingProfileSchema.extend({
  demo: z.boolean(),
  updatedAt: z.iso.datetime(),
});

export type FarmerProfileResponse = z.infer<typeof farmerProfileResponseSchema>;
