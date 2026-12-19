import { z } from 'zod';
import { cropSchema } from '../crops/crop-capabilities';

export const preferredLanguageSchema = z.enum(['pidgin', 'english']);
export { cropSchema } from '../crops/crop-capabilities';
const storedCropSchema = z.enum(['cassava', 'maize', 'pepper', 'tomato', 'rice', 'yam']);

const optionalText = z
  .string()
  .trim()
  .max(120)
  .transform((value) => (value.length === 0 ? undefined : value))
  .optional();

const profileShape = z.object({
  preferredLanguage: preferredLanguageSchema,
  crops: z.array(cropSchema).max(3).default([]),
  state: optionalText,
  lga: optionalText,
}).strict();

export const onboardingProfileSchema = profileShape.superRefine((profile, context) => {
  if (new Set(profile.crops).size !== profile.crops.length) {
    context.addIssue({ code: 'custom', path: ['crops'], message: 'Crop selections must be unique.' });
  }
});

export type OnboardingProfileInput = z.infer<typeof onboardingProfileSchema>;

export const farmerProfileResponseSchema = profileShape.extend({
  crops: z.array(storedCropSchema).max(6),
  demo: z.boolean(),
  updatedAt: z.iso.datetime(),
});

export type FarmerProfileResponse = z.infer<typeof farmerProfileResponseSchema>;
