import type { DomainErrorCode, DomainResult } from './types.js';

export function failure(code: DomainErrorCode, message: string): DomainResult<never> {
  return { ok: false, error: { code, message } };
}
