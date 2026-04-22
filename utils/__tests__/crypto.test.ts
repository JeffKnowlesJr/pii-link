import {
  bytesToBase64,
  base64ToBytes,
  encryptJson,
  decryptJson,
  importRawKey,
  sha256Base64,
} from '../crypto';

describe('crypto utilities', () => {
  describe('base64 conversion', () => {
    it('should convert bytes to base64', () => {
      const bytes = new Uint8Array([72, 101, 108, 108, 111]); // "Hello"
      const base64 = bytesToBase64(bytes);
      expect(base64).toBe('SGVsbG8=');
    });

    it('should convert ArrayBuffer to base64', () => {
      const buffer = new Uint8Array([72, 101, 108, 108, 111]).buffer;
      const base64 = bytesToBase64(buffer);
      expect(base64).toBe('SGVsbG8=');
    });

    it('should convert base64 to bytes', () => {
      const base64 = 'SGVsbG8=';
      const bytes = base64ToBytes(base64);
      expect(bytes).toBeInstanceOf(Uint8Array);
      expect(Array.from(bytes)).toEqual([72, 101, 108, 108, 111]);
    });

    it('should handle round-trip conversion', () => {
      const original = new Uint8Array([1, 2, 3, 4, 5, 255]);
      const base64 = bytesToBase64(original);
      const decoded = base64ToBytes(base64);
      expect(Array.from(decoded)).toEqual(Array.from(original));
    });
  });

  describe('JSON encryption/decryption', () => {
    let key: CryptoKey;

    beforeAll(async () => {
      const rawKey = new Uint8Array(32);
      crypto.getRandomValues(rawKey);
      const ab = new ArrayBuffer(32);
      new Uint8Array(ab).set(rawKey);
      key = await importRawKey(ab);
    });

    it('should encrypt JSON data', async () => {
      const data = { name: 'Test', value: 123 };
      const encrypted = await encryptJson(key, data);

      expect(encrypted).toHaveProperty('v');
      expect(encrypted).toHaveProperty('alg');
      expect(encrypted).toHaveProperty('iv');
      expect(encrypted).toHaveProperty('ciphertext');
      expect(encrypted.alg).toBe('AES-GCM');
      expect(encrypted.v).toBe(1);
    });

    it('should decrypt JSON data correctly', async () => {
      const original = { name: 'Test User', value: 42, nested: { foo: 'bar' } };
      const encrypted = await encryptJson(key, original);
      const decrypted = await decryptJson(key, encrypted);

      expect(decrypted).toEqual(original);
    });

    it('should handle empty objects', async () => {
      const original = {};
      const encrypted = await encryptJson(key, original);
      const decrypted = await decryptJson(key, encrypted);

      expect(decrypted).toEqual(original);
    });

    it('should handle arrays', async () => {
      const original = [1, 2, 3, 'test', { nested: true }];
      const encrypted = await encryptJson(key, original);
      const decrypted = await decryptJson(key, encrypted);

      expect(decrypted).toEqual(original);
    });

    it('should handle null values', async () => {
      const original = { value: null };
      const encrypted = await encryptJson(key, original);
      const decrypted = await decryptJson(key, encrypted);

      expect(decrypted).toEqual(original);
    });

    it('should produce different ciphertexts for same data (due to random IV)', async () => {
      const data = { test: 'data' };
      const encrypted1 = await encryptJson(key, data);
      const encrypted2 = await encryptJson(key, data);

      expect(encrypted1.ciphertext).not.toBe(encrypted2.ciphertext);
      expect(encrypted1.iv).not.toBe(encrypted2.iv);
    });

    it('should fail to decrypt with wrong key', async () => {
      const data = { secret: 'password' };
      const encrypted = await encryptJson(key, data);

      const wrongRawKey = new Uint8Array(32);
      crypto.getRandomValues(wrongRawKey);
      const ab = new ArrayBuffer(32);
      new Uint8Array(ab).set(wrongRawKey);
      const wrongKey = await importRawKey(ab);

      await expect(decryptJson(wrongKey, encrypted)).rejects.toThrow();
    });

    it('should fail to decrypt with unsupported algorithm', async () => {
      const invalidPayload = {
        v: 1,
        alg: 'INVALID' as any,
        iv: 'test',
        ciphertext: 'test',
      };

      await expect(decryptJson(key, invalidPayload)).rejects.toThrow('Unsupported algorithm');
    });
  });

  describe('SHA-256 hashing', () => {
    it('should produce consistent hashes', async () => {
      const input = 'test@example.com';
      const hash1 = await sha256Base64(input);
      const hash2 = await sha256Base64(input);

      expect(hash1).toBe(hash2);
      expect(typeof hash1).toBe('string');
      expect(hash1.length).toBeGreaterThan(0);
    });

    it('should produce different hashes for different inputs', async () => {
      const hash1 = await sha256Base64('test1@example.com');
      const hash2 = await sha256Base64('test2@example.com');

      expect(hash1).not.toBe(hash2);
    });

    it('should handle empty strings', async () => {
      const hash = await sha256Base64('');
      expect(typeof hash).toBe('string');
      expect(hash.length).toBeGreaterThan(0);
    });

    it('should handle unicode characters', async () => {
      const hash = await sha256Base64('测试@例え.com');
      expect(typeof hash).toBe('string');
      expect(hash.length).toBeGreaterThan(0);
    });
  });

  describe('key import', () => {
    it('should import raw key successfully', async () => {
      const rawKey = new Uint8Array(32);
      crypto.getRandomValues(rawKey);
      const ab = new ArrayBuffer(32);
      new Uint8Array(ab).set(rawKey);
      const key = await importRawKey(ab);

      expect(key).toBeDefined();
      expect(key.type).toBe('secret');
      expect(key.algorithm).toMatchObject({ name: 'AES-GCM' });
    });
  });
});

