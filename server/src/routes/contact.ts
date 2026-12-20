import { Router } from "express";
import { ContactRequest } from "@kr/shared";
import { isDbReady } from "../db/mongo";
import { AppError } from "../lib/errors";
import { logger } from "../lib/logger";
import type { RateLimiters } from "../middleware/rateLimit";
import { ContactMessageModel } from "../models/ContactMessage";

export function contactRouter(limiters: RateLimiters) {
  const router = Router();

  router.post("/", limiters.contact, async (req, res) => {
    const input = ContactRequest.parse(req.body);
    if (input.website) {
      // Honeypot tripped: respond as if accepted so bots learn nothing.
      res.status(202).json({ accepted: true });
      return;
    }
    if (!isDbReady()) {
      throw new AppError(503, "STORAGE_UNAVAILABLE", "The contact form is temporarily unavailable. Please email directly.");
    }
    const { website: _ignored, ...message } = input;
    await ContactMessageModel.create(message);
    logger.info("Contact message stored");
    res.status(202).json({ accepted: true });
  });

  return router;
}
