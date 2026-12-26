import { z } from "zod";
import { E164_RE, isValidPhone, normalizePhone } from "./phone";

export const phoneRe = E164_RE;
const phone = z
  .string()
  .trim()
  .refine(isValidPhone, "Enter a valid number (include country code outside India, e.g. +1 779 597 0565)")
  .transform(normalizePhone);
const email = z.union([z.literal(""), z.email("Enter a valid email")]).optional();

export const bookingSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name"),
  phone,
  email,
  service: z.string().trim().min(2, "Choose a procedure"),
  consultType: z.enum(["video", "in_person", "international"]).default("video"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time"),
  message: z.string().max(1000).optional(),
  website_hp: z.string().max(0).optional(), // honeypot, must stay empty
  attribution: z.record(z.string(), z.string()).optional(),
});
export type BookingInput = z.infer<typeof bookingSchema>;

export const leadSchema = z.object({
  name: z.string().trim().min(2, "Enter your name"),
  phone,
  email,
  service: z.string().optional(),
  message: z.string().max(1000).optional(),
  website_hp: z.string().max(0).optional(),
  attribution: z.record(z.string(), z.string()).optional(),
});
