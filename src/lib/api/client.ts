import type { z } from "zod";
import { API_URL } from "../config";
import { ApiErrorBody } from "./schemas";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly requestId?: string,
  ) {
    super(message);
  }
}

export interface ClientOptions {
  baseUrl?: string;
  getToken: () => string | null;
  onUnauthenticated?: () => void;
  fetch?: typeof fetch;
}

export interface RequestOptions<T extends z.ZodType> {
  body?: unknown;
  schema?: T;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

const NETWORK_MESSAGE = "Cannot reach the StockPilot API. Check that it is running and try again.";

/**
 * Typed client for the StockPilot API. JSON responses are validated with zod, so a contract change in the API surfaces
 * as a clear error instead of a broken screen. API errors become ApiError with the server's code, details and request
 * id.
 */
export function createClient(opts: ClientOptions) {
  const base = opts.baseUrl ?? API_URL;
  const doFetch = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));

  async function send(method: string, path: string, o: RequestOptions<z.ZodType>, accept: string): Promise<Response> {
    const headers: Record<string, string> = { accept, ...o.headers };
    const token = opts.getToken();
    if (token) headers.authorization = `Bearer ${token}`;
    let body: BodyInit | undefined;
    if (o.body !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(o.body);
    }
    let res: Response;
    try {
      res = await doFetch(`${base}/api/v1${path}`, { method, headers, body, signal: o.signal });
    } catch (err) {
      if ((err as Error).name === "AbortError") throw err;
      throw new ApiError(0, "NETWORK", NETWORK_MESSAGE);
    }
    if (!res.ok) {
      if (res.status === 401) opts.onUnauthenticated?.();
      const text = await res.text().catch(() => "");
      const parsed = ApiErrorBody.safeParse(text ? safeJson(text) : null);
      if (parsed.success) {
        const e = parsed.data.error;
        throw new ApiError(res.status, e.code, e.message, e.details, e.requestId);
      }
      throw new ApiError(res.status, "HTTP_ERROR", `Request failed (${res.status})`);
    }
    return res;
  }

  async function request<T extends z.ZodType>(
    method: string,
    path: string,
    o: RequestOptions<T> = {},
  ): Promise<z.infer<T>> {
    const res = await send(method, path, o, "application/json");
    const text = await res.text();
    const json: unknown = text ? safeJson(text) : null;
    if (!o.schema) return json as z.infer<T>;
    const parsed = o.schema.safeParse(json);
    if (!parsed.success) {
      console.error("Unexpected API response", path, parsed.error.issues);
      throw new ApiError(res.status, "CONTRACT", "The server sent a response this app does not understand.");
    }
    return parsed.data;
  }

  return {
    get: <T extends z.ZodType>(path: string, schema?: T, signal?: AbortSignal) =>
      request("GET", path, { schema, signal }),
    post: <T extends z.ZodType>(path: string, body?: unknown, schema?: T, headers?: Record<string, string>) =>
      request("POST", path, { body: body ?? {}, schema, headers }),
    put: <T extends z.ZodType>(path: string, body: unknown, schema?: T) => request("PUT", path, { body, schema }),
    patch: <T extends z.ZodType>(path: string, body: unknown, schema?: T) => request("PATCH", path, { body, schema }),
    del: <T extends z.ZodType>(path: string, schema?: T) => request("DELETE", path, { schema }),
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Field-level messages from a VALIDATION_ERROR, keyed by path. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !Array.isArray(err.details)) return {};
  const out: Record<string, string> = {};
  for (const d of err.details as { path?: string; message?: string }[]) {
    if (d?.path !== undefined && d.message) out[d.path] ??= d.message;
  }
  return out;
}

/** Plain-language messages for the error codes a person can act on. Everything else shows the server's message. */
const FRIENDLY: Record<string, string> = {
  FORBIDDEN: "Your role does not allow this.",
  RATE_LIMITED: "Too many requests. Wait a moment and try again.",
  PAYLOAD_TOO_LARGE: "The request is too large.",
  IDEMPOTENCY_MISMATCH: "This scan was already sent with different values. Scan again.",
};

/** Detail fields a refused stock command carries, in words. */
function detailText(d: Record<string, unknown>): string {
  const parts: string[] = [];
  if (typeof d.available === "number") parts.push(`available ${d.available}`);
  if (typeof d.onHand === "number") parts.push(`on hand ${d.onHand}`);
  if (typeof d.reserved === "number") parts.push(`reserved ${d.reserved}`);
  if (typeof d.remainingAllowed === "number") parts.push(`up to ${d.remainingAllowed} more`);
  if (typeof d.openTasks === "number") parts.push(`${d.openTasks} open pick task(s)`);
  if (typeof d.short === "number") parts.push(`short ${d.short}`);
  return parts.join(", ");
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const fields = Object.values(fieldErrors(err));
    const base = FRIENDLY[err.code] ?? err.message;
    if (fields.length) return `${base}: ${fields.slice(0, 3).join("; ")}`;
    const d = err.details;
    if (d && typeof d === "object" && !Array.isArray(d)) {
      const extra = detailText(d as Record<string, unknown>);
      if (extra && !base.includes(extra)) return `${base} (${extra})`;
    }
    return base;
  }
  return (err as Error)?.message ?? "Something went wrong";
}

/** The business rule a refusal names (details.rule), so the UI can link to it in the rule catalogue. */
export function ruleOf(err: unknown): string | null {
  if (!(err instanceof ApiError) || !err.details || typeof err.details !== "object") return null;
  const r = (err.details as { rule?: unknown }).rule;
  return typeof r === "string" ? r : null;
}

export const isCode = (err: unknown, code: string) => err instanceof ApiError && err.code === code;
