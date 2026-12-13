import type { ApiErrorCode, ApiErrorResponse, DomainError, DomainErrorCode } from '@gingerbread/domain';
import type { Env } from './env.js';

const DEFAULT_ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:8787',
  'http://127.0.0.1:8787',
]);

export function domainErrorToHttpStatus(code: DomainErrorCode): number {
  switch (code) {
    case 'ALL_SLOTS_CLAIMED':
    case 'SLOT_ALREADY_CLAIMED':
    case 'TARGET_OCCUPIED':
    case 'TARGET_WRONG_STEP':
    case 'BRICK_ID_IN_USE':
    case 'BOOK_CHANGED':
    case 'CELL_OCCUPIED':
    case 'SURPRISE_ANCHOR_OCCUPIED':
    case 'SURPRISE_ALREADY_UNWRAPPED':
      return 409;
    case 'TARGET_WRONG_KIT':
    case 'BRICK_REMOVE_FORBIDDEN':
    case 'SURPRISE_FORBIDDEN':
    case 'SURPRISE_SEALED':
    case 'SOLO_DEMO_PUBLISH_FORBIDDEN':
      return 403;
    case 'TARGET_NOT_FOUND':
    case 'BRICK_NOT_FOUND':
    case 'SURPRISE_NOT_FOUND':
      return 404;
    default:
      return 400;
  }
}

export function resolveCorsOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;

  const requestUrl = new URL(request.url);
  if (origin === requestUrl.origin) {
    return origin;
  }
  if (DEFAULT_ALLOWED_ORIGINS.has(origin)) {
    return origin;
  }
  if (env.ALLOWED_ORIGINS) {
    const extras = env.ALLOWED_ORIGINS.split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (extras.includes('*') || extras.includes(origin)) {
      return origin;
    }
  }
  return null;
}

export function buildCorsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers();
  const allowedOrigin = resolveCorsOrigin(request, env);
  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', allowedOrigin);
    headers.set('Vary', 'Origin');
  }
  if (request.method === 'OPTIONS') {
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Builder-Slot');
    headers.set('Access-Control-Max-Age', '86400');
  }
  return headers;
}

export function applyPrivacyHeaders(headers: Headers, isMedia = false): void {
  headers.set('Cache-Control', isMedia ? 'private, no-store' : 'no-store');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
}

export interface JsonResponseOptions {
  status?: number;
  isPrivate?: boolean;
  extraHeaders?: Record<string, string>;
}

export function jsonResponse<T>(
  request: Request,
  env: Env,
  body: T,
  options: JsonResponseOptions = {},
): Response {
  const headers = buildCorsHeaders(request, env);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  if (options.isPrivate) {
    applyPrivacyHeaders(headers);
  }
  if (options.extraHeaders) {
    for (const [key, value] of Object.entries(options.extraHeaders)) {
      headers.set(key, value);
    }
  }
  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers,
  });
}

export function errorResponse(
  request: Request,
  env: Env,
  status: number,
  code: ApiErrorCode,
  message: string,
  options: { isPrivate?: boolean; extraHeaders?: Record<string, string> } = {},
): Response {
  const payload: ApiErrorResponse = {
    error: { code, message },
  };
  return jsonResponse(request, env, payload, {
    status,
    isPrivate: options.isPrivate,
    extraHeaders: options.extraHeaders,
  });
}

export function domainErrorResponse(
  request: Request,
  env: Env,
  error: DomainError,
  options: { isPrivate?: boolean } = {},
): Response {
  return errorResponse(
    request,
    env,
    domainErrorToHttpStatus(error.code),
    error.code,
    error.message,
    options,
  );
}
