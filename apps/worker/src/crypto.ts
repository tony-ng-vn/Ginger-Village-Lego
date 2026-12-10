const PAIR_KEY_BYTES = 24; // 192 bits of entropy -> 32 base64url chars
const PAIR_KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export function generatePairKey(): string {
  const bytes = new Uint8Array(PAIR_KEY_BYTES);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export function isValidPairKeyFormat(pairKey: string): boolean {
  return PAIR_KEY_PATTERN.test(pairKey);
}

export async function hashPairKey(pairKey: string): Promise<string> {
  const encoded = new TextEncoder().encode(pairKey);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return toHex(new Uint8Array(digest));
}

export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  if (aBytes.length !== bBytes.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i]! ^ bBytes[i]!;
  }
  return diff === 0;
}

export function generateId(): string {
  return crypto.randomUUID();
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function toHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, '0');
  }
  return hex;
}
