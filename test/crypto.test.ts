import { createHash, createHmac, pbkdf2Sync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  hmacSha256Js,
  pbkdf2Sha256,
  pbkdf2Sha256Js,
  randomUUID,
  sha256Hex,
  sha256Js,
  toHex,
} from '../src/core/crypto';

const enc = (s: string) => new TextEncoder().encode(s);

describe('criptografia em JavaScript (para http:// pelo IP da rede)', () => {
  it('SHA-256 igual ao do Node em vários tamanhos (inclusive bordas de bloco)', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000, 70_000]) {
      const data = new Uint8Array(n).map((_, i) => (i * 31 + 7) & 0xff);
      expect(toHex(sha256Js(data)), `tamanho ${n}`).toBe(createHash('sha256').update(data).digest('hex'));
    }
    expect(toHex(sha256Js(enc('ação ✓')))).toBe(createHash('sha256').update('ação ✓').digest('hex'));
  });

  it('HMAC-SHA256 igual ao do Node (chave curta e chave maior que 64 bytes)', () => {
    for (const key of ['k', 'x'.repeat(64), 'y'.repeat(100)]) {
      expect(toHex(hmacSha256Js(enc(key), enc('mensagem')))).toBe(
        createHmac('sha256', key).update('mensagem').digest('hex'),
      );
    }
  });

  it('PBKDF2-SHA256 igual ao do Node e ao WebCrypto (senhas antigas continuam valendo)', async () => {
    const salt = new Uint8Array(16).map((_, i) => i * 13);
    for (const [pass, it] of [['segredo123', 1], ['segredo123', 1000], ['çenha longa com acentos ✓', 4096]] as const) {
      const js = toHex(pbkdf2Sha256Js(enc(pass), salt, it));
      expect(js).toBe(pbkdf2Sync(pass, salt, it, 32, 'sha256').toString('hex'));
      expect(toHex(await pbkdf2Sha256(pass, salt, it))).toBe(js); // caminho WebCrypto
    }
  });

  it('sem crypto.subtle e randomUUID, ainda funciona', async () => {
    const original = globalThis.crypto;
    const semSubtle = { getRandomValues: original.getRandomValues.bind(original) } as Crypto;
    Object.defineProperty(globalThis, 'crypto', { value: semSubtle, configurable: true });
    try {
      expect(await sha256Hex('abc')).toBe(createHash('sha256').update('abc').digest('hex'));
      const salt = new Uint8Array(16);
      expect(toHex(await pbkdf2Sha256('senha1234', salt, 150_000))).toBe(
        pbkdf2Sync('senha1234', salt, 150_000, 32, 'sha256').toString('hex'),
      );
      const id = randomUUID();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(randomUUID()).not.toBe(id);
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true });
    }
  });
});
