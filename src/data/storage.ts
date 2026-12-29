import { Preferences } from '@capacitor/preferences';

/**
 * Armazenamento chave/valor simples. A implementação local usa o plugin
 * Preferences do Capacitor (SharedPreferences no Android, UserDefaults no iOS,
 * localStorage no navegador).
 *
 * Quando o volume crescer (muitas tarefas, imagens), troque por SQLite
 * sem mexer no resto do app.
 */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export class PreferencesStore implements KeyValueStore {
  async get(key: string) {
    const { value } = await Preferences.get({ key });
    return value;
  }
  async set(key: string, value: string) {
    await Preferences.set({ key, value });
  }
  async remove(key: string) {
    await Preferences.remove({ key });
  }
}

/** Usado nos testes. */
export class MemoryStore implements KeyValueStore {
  private data = new Map<string, string>();
  async get(key: string) {
    return this.data.get(key) ?? null;
  }
  async set(key: string, value: string) {
    this.data.set(key, value);
  }
  async remove(key: string) {
    this.data.delete(key);
  }
}

export async function readJson<T>(
  store: KeyValueStore,
  key: string,
  fallback: T,
): Promise<T> {
  const raw = await store.get(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    console.warn(`[storage] valor inválido em "${key}", usando padrão`);
    return fallback;
  }
}

export async function writeJson(
  store: KeyValueStore,
  key: string,
  value: unknown,
): Promise<void> {
  await store.set(key, JSON.stringify(value));
}
