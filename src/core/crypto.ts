/**
 * Criptografia que funciona em qualquer contexto.
 *
 * O navegador só oferece `crypto.subtle` e `crypto.randomUUID` em contexto
 * seguro (https ou localhost). Ao abrir o app pelo IP da rede, como em
 * `http://192.168.0.10:5173` no celular ou no PC durante o desenvolvimento,
 * eles não existem. Aqui usamos a versão nativa quando há, e senão uma
 * implementação em JavaScript com o MESMO resultado (SHA-256, HMAC e
 * PBKDF2-SHA256, conferidos nos testes contra o Node).
 *
 * `crypto.getRandomValues` existe em qualquer contexto e é a fonte de
 * aleatoriedade das duas versões.
 */

const subtle = (): SubtleCrypto | undefined => globalThis.crypto?.subtle;

// ---------------------------------------------------------------- SHA-256

const K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const H0 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
const W = new Int32Array(64);

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** Processa um bloco de 64 bytes, atualizando o estado (8 palavras). */
function compress(s: Int32Array, b: Uint8Array, off: number): void {
  for (let i = 0; i < 16; i++) {
    const j = off + i * 4;
    W[i] = (b[j] << 24) | (b[j + 1] << 16) | (b[j + 2] << 8) | b[j + 3];
  }
  for (let i = 16; i < 64; i++) {
    const x = W[i - 15];
    const y = W[i - 2];
    const s0 = rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3);
    const s1 = rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10);
    W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
  }
  let a = s[0], bb = s[1], c = s[2], d = s[3], e = s[4], f = s[5], g = s[6], h = s[7];
  for (let i = 0; i < 64; i++) {
    const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
    const ch = (e & f) ^ (~e & g);
    const t1 = (h + S1 + ch + K[i] + W[i]) | 0;
    const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
    const maj = (a & bb) ^ (a & c) ^ (bb & c);
    const t2 = (S0 + maj) | 0;
    h = g;
    g = f;
    f = e;
    e = (d + t1) | 0;
    d = c;
    c = bb;
    bb = a;
    a = (t1 + t2) | 0;
  }
  s[0] = (s[0] + a) | 0;
  s[1] = (s[1] + bb) | 0;
  s[2] = (s[2] + c) | 0;
  s[3] = (s[3] + d) | 0;
  s[4] = (s[4] + e) | 0;
  s[5] = (s[5] + f) | 0;
  s[6] = (s[6] + g) | 0;
  s[7] = (s[7] + h) | 0;
}

/**
 * Termina o hash de `msg`, a partir de um estado que já processou
 * `prefixLen` bytes (múltiplo de 64). Usado pelo HMAC com estado pré-calculado.
 */
function finish(state: Int32Array, msg: Uint8Array, prefixLen = 0): Uint8Array {
  const s = Int32Array.from(state);
  const len = msg.length;
  const padded = new Uint8Array((((len + 9 + 63) >> 6) << 6));
  padded.set(msg);
  padded[len] = 0x80;
  const bits = (prefixLen + len) * 8;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, Math.floor(bits / 0x100000000));
  dv.setUint32(padded.length - 4, bits >>> 0);
  for (let off = 0; off < padded.length; off += 64) compress(s, padded, off);
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) ov.setUint32(i * 4, s[i] >>> 0);
  return out;
}

/** SHA-256 em JavaScript puro. */
export function sha256Js(data: Uint8Array): Uint8Array {
  return finish(Int32Array.from(H0), data);
}

/** Estados do HMAC já com a chave processada (ipad e opad). */
function hmacStates(key: Uint8Array): { inner: Int32Array; outer: Int32Array } {
  const k = new Uint8Array(64);
  k.set(key.length > 64 ? sha256Js(key) : key);
  const ipad = k.map((x) => x ^ 0x36);
  const opad = k.map((x) => x ^ 0x5c);
  const inner = Int32Array.from(H0);
  const outer = Int32Array.from(H0);
  compress(inner, ipad, 0);
  compress(outer, opad, 0);
  return { inner, outer };
}

function hmacWith(states: { inner: Int32Array; outer: Int32Array }, msg: Uint8Array): Uint8Array {
  return finish(states.outer, finish(states.inner, msg, 64), 64);
}

/** HMAC-SHA256 em JavaScript puro. */
export function hmacSha256Js(key: Uint8Array, msg: Uint8Array): Uint8Array {
  return hmacWith(hmacStates(key), msg);
}

/** PBKDF2-HMAC-SHA256 em JavaScript puro (até 32 bytes de saída). */
export function pbkdf2Sha256Js(password: Uint8Array, salt: Uint8Array, iterations: number, bytes = 32): Uint8Array {
  if (bytes > 32) throw new Error('pbkdf2Sha256Js: no máximo 32 bytes');
  const states = hmacStates(password);
  const first = new Uint8Array(salt.length + 4);
  first.set(salt);
  first[salt.length + 3] = 1; // INT(1), bloco único
  let u = hmacWith(states, first);
  const t = u.slice();
  for (let i = 1; i < iterations; i++) {
    u = hmacWith(states, u);
    for (let j = 0; j < 32; j++) t[j] ^= u[j];
  }
  return t.slice(0, bytes);
}

// -------------------------------------------------------- API usada pelo app

export const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

/** SHA-256 de um texto (UTF-8), em hexadecimal. */
export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const s = subtle();
  if (s) return toHex(new Uint8Array(await s.digest('SHA-256', data)));
  return toHex(sha256Js(data));
}

/** PBKDF2-SHA256 de uma senha: 32 bytes. Mesmo resultado nas duas versões. */
export async function pbkdf2Sha256(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const pass = new TextEncoder().encode(password);
  const s = subtle();
  if (!s) return pbkdf2Sha256Js(pass, salt, iterations, 32);
  const key = await s.importKey('raw', pass, 'PBKDF2', false, ['deriveBits']);
  const bits = await s.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256);
  return new Uint8Array(bits);
}

export function randomBytes(n: number): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

/** UUID v4. Usa crypto.randomUUID quando existe (só em contexto seguro). */
export function randomUUID(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = toHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
