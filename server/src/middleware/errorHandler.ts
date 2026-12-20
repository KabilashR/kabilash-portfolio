import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import type { ApiErrorBody } from "@kr/shared";
import { AppError } from "../lib/errors";
import { logger } from "../lib/logger";

export const notFoundHandler: RequestHandler = (req, res) => {
  const body: ApiErrorBody = { error: { code: "NOT_FOUND", message: "Route not found", requestId: String(req.id) } };
  res.status(404).json(body);
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let status = 500;
  let body: ApiErrorBody = {
    error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again.", requestId: String(req.id) },
  };

  if (err instanceof AppError) {
    status = err.status;
    body = { error: { code: err.code, message: err.message, requestId: String(req.id), details: err.details } };
  } else if (err instanceof ZodError) {
    status = 400;
    body = {
      error: {
        code: "VALIDATION_ERROR",
        message: err.issues[0]?.message ?? "Invalid request",
        requestId: String(req.id),
        details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
    };
  } else if (
    typeof err === "object" && err !== null && "type" in err &&
    (err as { type?: string }).type === "entity.too.large"
  ) {
    status = 413;
    body = { error: { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large", requestId: String(req.id) } };
  } else if (
    typeof err === "object" && err !== null && "type" in err &&
    (err as { type?: string }).type === "entity.parse.failed"
  ) {
    status = 400;
    body = { error: { code: "VALIDATION_ERROR", message: "Malformed JSON body", requestId: String(req.id) } };
  }

  if (status >= 500) {
    // Log the error class and message only; never the request body.
    logger.error({ requestId: String(req.id), err: err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : String(err) }, "Unhandled error");
  }
  if (res.headersSent) return;
  if (status === 503) res.setHeader("Retry-After", "10");
  res.status(status).json(body);
};
