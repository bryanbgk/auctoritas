import type { AppEventBus } from '../core/events';
import { newId, nowIso } from '../core/ids';
import type { Unsubscribe, User } from '../core/types';
import { readJson, writeJson, type KeyValueStore } from '../data/storage';
import {
  AuthError,
  normalizeEmail,
  PASSWORD_MIN,
  type AuthService,
} from './AuthService';

const USERS_KEY = 'auth.users.v1';
const SESSION_KEY = 'auth.session.v1';
const ITERATIONS = 150_000;

interface StoredUser extends User {
  salt: string; // base64
  hash: string; // base64
  iterations: number;
}

/**
 * Login local, só neste aparelho. Serve para desenvolver e testar o app
 * enquanto a nuvem não entra. A senha nunca é salva: guardamos apenas um
 * hash PBKDF2-SHA256 com sal aleatório.
 *
 * Não é proteção contra alguém com acesso root ao aparelho; a segurança de
 * verdade vem com o Firebase Authentication.
 */
export class LocalAuthService implements AuthService {
  private user: User | null = null;
  private listeners = new Set<(u: User | null) => void>();

  constructor(
    private store: KeyValueStore,
    private events?: AppEventBus,
  ) {}

  async init(): Promise<User | null> {
    const sessionId = await this.store.get(SESSION_KEY);
    if (sessionId) {
      const users = await this.users();
      const found = users.find((u) => u.id === sessionId);
      this.user = found ? toPublic(found) : null;
      if (!found) await this.store.remove(SESSION_KEY);
    }
    return this.user;
  }

  currentUser() {
    return this.user;
  }

  async signUp(input: {
    email: string;
    password: string;
    displayName?: string;
  }): Promise<User> {
    const email = normalizeEmail(input.email);
    if (input.password.length < PASSWORD_MIN)
      throw new AuthError('weak-password');

    const users = await this.users();
    if (users.some((u) => u.email === email)) throw new AuthError('email-in-use');

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await derive(input.password, salt, ITERATIONS);
    const stored: StoredUser = {
      id: newId(),
      email,
      displayName: input.displayName?.trim() || email.split('@')[0],
      createdAt: nowIso(),
      salt: toB64(salt),
      hash: toB64(hash),
      iterations: ITERATIONS,
    };
    users.push(stored);
    await writeJson(this.store, USERS_KEY, users);
    await this.setSession(stored);
    return toPublic(stored);
  }

  async signIn(emailRaw: string, password: string): Promise<User> {
    let email: string;
    try {
      email = normalizeEmail(emailRaw);
    } catch {
      throw new AuthError('invalid-credentials');
    }
    const users = await this.users();
    const found = users.find((u) => u.email === email);
    if (!found) throw new AuthError('invalid-credentials');

    const hash = await derive(password, fromB64(found.salt), found.iterations);
    if (!equal(hash, fromB64(found.hash)))
      throw new AuthError('invalid-credentials');

    await this.setSession(found);
    return toPublic(found);
  }

  async signOut(): Promise<void> {
    await this.store.remove(SESSION_KEY);
    this.setUser(null);
  }

  onChange(listener: (u: User | null) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private async users(): Promise<StoredUser[]> {
    return readJson<StoredUser[]>(this.store, USERS_KEY, []);
  }

  private async setSession(u: StoredUser) {
    await this.store.set(SESSION_KEY, u.id);
    this.setUser(toPublic(u));
  }

  private setUser(u: User | null) {
    this.user = u;
    for (const l of this.listeners) l(u);
    this.events?.emit('auth.changed', { user: u });
  }
}

function toPublic(u: StoredUser): User {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    createdAt: u.createdAt,
  };
}

async function derive(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

function equal(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
