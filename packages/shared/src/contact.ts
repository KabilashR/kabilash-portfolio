import { z } from "zod";

export const ContactRequest = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(5000),
  /** Honeypot: real users never fill this hidden field. */
  website: z.string().max(200).optional(),
});
export type ContactRequest = z.infer<typeof ContactRequest>;
