import type { SortMode, Unsubscribe, UserSettings } from '../core/types';
import { isValidTime, OFFSET_MAX_MINUTES, SORT_LABELS } from './TaskRepository';
import { readJson, writeJson, type KeyValueStore } from './storage';

export const DEFAULT_SETTINGS: UserSettings = {
  notifications: {
    enabled: true,
    defaultOffsetMinutes: 60,
    allDayTime: '09:00',
  },
  sort: 'smart',
  view: 'list',
};

/** Configurações do usuário (por conta). Vão para a nuvem junto com as tarefas. */
export interface SettingsRepository {
  get(userId: string): Promise<UserSettings>;
  save(userId: string, settings: UserSettings): Promise<UserSettings>;
  subscribe(userId: string, listener: (s: UserSettings) => void): Unsubscribe;
}

export function normalizeSettings(raw: Partial<UserSettings> | null | undefined): UserSettings {
  const n = { ...DEFAULT_SETTINGS.notifications, ...(raw?.notifications ?? {}) };
  const offset = Math.round(Number(n.defaultOffsetMinutes));
  return {
    notifications: {
      enabled: !!n.enabled,
      defaultOffsetMinutes:
        Number.isFinite(offset) && offset >= 0 && offset <= OFFSET_MAX_MINUTES
          ? offset
          : DEFAULT_SETTINGS.notifications.defaultOffsetMinutes,
      allDayTime: isValidTime(n.allDayTime)
        ? n.allDayTime
        : DEFAULT_SETTINGS.notifications.allDayTime,
    },
    sort:
      raw?.sort && raw.sort in SORT_LABELS ? (raw.sort as SortMode) : DEFAULT_SETTINGS.sort,
    view: typeof raw?.view === 'string' && raw.view.length < 130 ? raw.view : DEFAULT_SETTINGS.view,
  };
}

export class LocalSettingsRepository implements SettingsRepository {
  private listeners = new Set<{ userId: string; fn: (s: UserSettings) => void }>();

  constructor(private store: KeyValueStore) {}

  private key(userId: string) {
    return `settings.v1.${userId}`;
  }

  async get(userId: string): Promise<UserSettings> {
    return normalizeSettings(await readJson<Partial<UserSettings> | null>(this.store, this.key(userId), null));
  }

  async save(userId: string, settings: UserSettings): Promise<UserSettings> {
    const clean = normalizeSettings(settings);
    await writeJson(this.store, this.key(userId), clean);
    for (const l of this.listeners) if (l.userId === userId) l.fn(clean);
    return clean;
  }

  subscribe(userId: string, fn: (s: UserSettings) => void): Unsubscribe {
    const entry = { userId, fn };
    this.listeners.add(entry);
    this.get(userId).then((s) => {
      if (this.listeners.has(entry)) fn(s);
    });
    return () => this.listeners.delete(entry);
  }
}
