// Lightweight crypto utilities using WebCrypto.
// NOTE: This is a scaffold. Do not store keys persistently client-side.

export type EncryptedPayload = {
  v: number; // version
  alg: 'AES-GCM';
  iv: string; // base64
  ciphertext: string; // base64
};

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function toBase64(bytes: ArrayBuffer): string {
  const binary = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Exported helpers for consumers that need base64 conversion
export function base64ToBytes(b64: string): Uint8Array {
  return fromBase64(b64);
}

export function bytesToBase64(bytes: Uint8Array | ArrayBuffer): string {
  return toBase64(bytes instanceof ArrayBuffer ? bytes : bytes.buffer as ArrayBuffer);
}

export async function importRawKey(rawKeyBytes: ArrayBuffer | Uint8Array): Promise<CryptoKey> {
  const keyData = rawKeyBytes instanceof Uint8Array ? rawKeyBytes : new Uint8Array(rawKeyBytes);
  return crypto.subtle.importKey('raw', keyData as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptJson(key: CryptoKey, data: unknown, version = 1): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = textEncoder.encode(JSON.stringify(data));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return {
    v: version,
    alg: 'AES-GCM',
    iv: toBase64(iv.buffer),
    ciphertext: toBase64(ciphertext),
  };
}

export async function decryptJson<T = unknown>(key: CryptoKey, payload: EncryptedPayload): Promise<T> {
  if (payload.alg !== 'AES-GCM') throw new Error('Unsupported algorithm');
  const iv = fromBase64(payload.iv);
  const ct = fromBase64(payload.ciphertext);
  // Type assertion needed for WebCrypto API compatibility with TypeScript 5.x strict mode
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as any }, key, ct as any);
  return JSON.parse(textDecoder.decode(plaintext)) as T;
}

export async function encryptBlob(key: CryptoKey, blob: Blob, version = 1): Promise<{ payload: EncryptedPayload; blob: Blob }>{
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const arrayBuf = await blob.arrayBuffer();
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, arrayBuf);
  const payload: EncryptedPayload = { v: version, alg: 'AES-GCM', iv: toBase64(iv.buffer), ciphertext: toBase64(ciphertext) };
  // Keep encrypted content as Blob for upload
  return { payload, blob: new Blob([ciphertext]) };
}

export async function decryptBlob(key: CryptoKey, payload: EncryptedPayload, encrypted: ArrayBuffer): Promise<Blob> {
  if (payload.alg !== 'AES-GCM') throw new Error('Unsupported algorithm');
  const iv = fromBase64(payload.iv);
  // Type assertion needed for WebCrypto API compatibility with TypeScript 5.x strict mode
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as any }, key, encrypted);
  return new Blob([plaintext]);
}

// Hash helper for index fields (e.g., emailHash)
export async function sha256Base64(input: string): Promise<string> {
  const data = textEncoder.encode(input);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return toBase64(hash);
}


