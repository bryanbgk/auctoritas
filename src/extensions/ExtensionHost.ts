import type { AppEventBus } from '../core/events';
import type { Task, Unsubscribe, User } from '../core/types';
import { readJson, writeJson, type KeyValueStore } from '../data/storage';
import type { TaskRepository } from '../data/TaskRepository';
import {
  EXTENSION_API_VERSION,
  type CardBadge,
  type EditorSection,
  type Extension,
  type ExtensionContext,
  type HomeCard,
  type SettingsSection,
  type TaskAction,
  type ViewContribution,
} from './api';

export interface Owned<T> {
  extensionId: string;
  item: T;
}

export interface ContributionsSnapshot {
  badges: Owned<(task: Task) => CardBadge | CardBadge[] | null | undefined>[];
  editorSections: Owned<EditorSection>[];
  settingsSections: Owned<SettingsSection>[];
  homeCards: Owned<HomeCard>[];
  taskActions: Owned<TaskAction>[];
  views: Owned<ViewContribution>[];
}

/** De onde a extensão veio: compilada no app, catálogo oficial ou URL de desenvolvimento. */
export type ExtensionSource = 'builtin' | 'catalog' | 'dev';

export interface ExtensionInfo {
  extension: Extension;
  source: ExtensionSource;
  enabled: boolean;
  active: boolean;
  error: string | null;
}

const EMPTY: ContributionsSnapshot = {
  badges: [],
  editorSections: [],
  settingsSections: [],
  homeCards: [],
  taskActions: [],
  views: [],
};

/**
 * Carrega, liga e desliga extensões para o usuário logado e guarda o que
 * cada uma contribuiu para a interface. Erros de uma extensão ficam isolados
 * nela (não derrubam o app nem as outras).
 */
export class ExtensionHost {
  private user: User | null = null;
  private enabled = new Map<string, boolean>();
  private active = new Map<string, { disposers: Unsubscribe[]; ctx: ExtensionContext }>();
  private errors = new Map<string, string>();
  private snapshot: ContributionsSnapshot = EMPTY;
  private listeners = new Set<() => void>();
  private infoCache: ExtensionInfo[] | null = null;
  private sources = new Map<string, ExtensionSource>();
  /** Escolhas salvas do usuário atual (liga/desliga), para extensões adicionadas depois. */
  private saved: Record<string, boolean> = {};

  private extensions: Extension[];

  constructor(
    builtins: Extension[],
    private deps: { tasks: TaskRepository; events: AppEventBus; store: KeyValueStore },
  ) {
    this.extensions = [];
    for (const ext of builtins) {
      if (this.sources.has(ext.manifest.id)) throw new Error(`Extensão duplicada: ${ext.manifest.id}`);
      this.extensions.push(ext);
      this.sources.set(ext.manifest.id, 'builtin');
    }
  }

  // ------------------------------------------------- extensões instaladas

  /**
   * Adiciona uma extensão carregada em tempo de execução (catálogo ou URL).
   * Se houver usuário logado e ela estiver ligada, já ativa.
   */
  async add(ext: Extension, source: Exclude<ExtensionSource, 'builtin'>): Promise<void> {
    const id = ext.manifest.id;
    if (this.sources.get(id) === 'builtin')
      throw new Error(`"${id}" é uma extensão interna do app e não pode ser substituída.`);
    if (this.sources.has(id)) await this.remove(id);
    this.extensions.push(ext);
    this.sources.set(id, source);
    if (this.user) {
      const on = this.saved[id] ?? ext.manifest.enabledByDefault ?? true;
      this.enabled.set(id, on);
      if (on) await this.activate(ext);
    }
    this.changed();
  }

  /** Remove uma extensão instalada (desativa e tira da lista). */
  async remove(id: string): Promise<void> {
    if (this.sources.get(id) === 'builtin') throw new Error(`"${id}" é interna e não pode ser removida.`);
    await this.deactivate(id);
    this.extensions = this.extensions.filter((e) => e.manifest.id !== id);
    this.sources.delete(id);
    this.enabled.delete(id);
    this.errors.delete(id);
    this.changed();
  }

  has(id: string): boolean {
    return this.sources.has(id);
  }

  // ------------------------------------------------------------ ciclo de vida

  async start(user: User): Promise<void> {
    if (this.user?.id === user.id) return;
    await this.stop();
    this.user = user;
    const saved = await readJson<Record<string, boolean>>(this.deps.store, this.enabledKey(), {});
    this.saved = saved;
    this.enabled.clear();
    for (const ext of this.extensions) {
      const on = saved[ext.manifest.id] ?? ext.manifest.enabledByDefault ?? true;
      this.enabled.set(ext.manifest.id, on);
      if (on) await this.activate(ext);
    }
    this.changed();
  }

  async stop(): Promise<void> {
    for (const id of [...this.active.keys()]) await this.deactivate(id);
    this.user = null;
    this.changed();
  }

  async setEnabled(id: string, on: boolean): Promise<void> {
    const ext = this.extensions.find((e) => e.manifest.id === id);
    if (!ext || !this.user) return;
    this.enabled.set(id, on);
    this.saved = { ...this.saved, [id]: on };
    await writeJson(this.deps.store, this.enabledKey(), this.saved);
    if (on) await this.activate(ext);
    else await this.deactivate(id);
    this.changed();
  }

  private enabledKey() {
    return `extensions.enabled.v1.${this.user!.id}`;
  }

  private async activate(ext: Extension) {
    const id = ext.manifest.id;
    if (this.active.has(id) || !this.user || !this.extensions.includes(ext)) return;
    this.errors.delete(id);
    if (ext.manifest.apiVersion !== EXTENSION_API_VERSION) {
      this.errors.set(id, `Requer apiVersion ${ext.manifest.apiVersion}; o app oferece ${EXTENSION_API_VERSION}.`);
      return;
    }
    const disposers: Unsubscribe[] = [];
    const ctx = this.createContext(ext, disposers);
    this.active.set(id, { disposers, ctx });
    try {
      await ext.activate(ctx);
    } catch (err) {
      console.error(`[ext:${id}] falha ao ativar`, err);
      this.errors.set(id, err instanceof Error ? err.message : String(err));
      await this.deactivate(id);
    }
  }

  private async deactivate(id: string) {
    const entry = this.active.get(id);
    if (!entry) return;
    this.active.delete(id);
    for (const d of entry.disposers.splice(0)) {
      try {
        d();
      } catch (err) {
        console.error(`[ext:${id}] erro ao desfazer registro`, err);
      }
    }
    try {
      await this.extensions.find((e) => e.manifest.id === id)?.deactivate?.();
    } catch (err) {
      console.error(`[ext:${id}] erro em deactivate`, err);
    }
    this.rebuild();
  }

  // ------------------------------------------------------------------ contexto

  private createContext(ext: Extension, disposers: Unsubscribe[]): ExtensionContext {
    const id = ext.manifest.id;
    const user = this.user!;
    const { tasks, events, store } = this.deps;
    const track = (off: Unsubscribe): Unsubscribe => {
      disposers.push(off);
      return () => {
        const i = disposers.indexOf(off);
        if (i >= 0) disposers.splice(i, 1);
        off();
      };
    };
    const contrib = <K extends keyof ContributionsSnapshot>(kind: K, item: ContributionsSnapshot[K][number]['item']) => {
      const owned = { extensionId: id, item } as ContributionsSnapshot[K][number];
      this.registry[kind].push(owned as never);
      this.rebuild();
      return track(() => {
        const list = this.registry[kind] as unknown[];
        const i = list.indexOf(owned);
        if (i >= 0) list.splice(i, 1);
        this.rebuild();
      });
    };
    const storageKey = (key: string) => `ext.${id}.${user.id}.${key}`;
    const mine = async (taskId: string) => {
      const t = await tasks.get(taskId);
      if (!t || !t.memberIds.includes(user.id)) throw new Error('Tarefa não encontrada.');
      return t;
    };

    const ctx: ExtensionContext = {
      manifest: ext.manifest,
      user,
      log: (...args) => console.log(`[ext:${id}]`, ...args),
      events: {
        on: (event, handler) =>
          track(
            events.on(event, (payload) => {
              try {
                handler(payload);
              } catch (err) {
                console.error(`[ext:${id}] erro no evento ${String(event)}`, err);
              }
            }),
          ),
      },
      tasks: {
        list: () => tasks.list(user.id),
        get: async (taskId) => {
          const t = await tasks.get(taskId);
          return t && t.memberIds.includes(user.id) ? t : null;
        },
        create: (input) => tasks.create(user.id, input),
        update: async (taskId, patch) => {
          await mine(taskId);
          return tasks.update(taskId, patch);
        },
        getData: <T,>(task: Task) => task.ext?.[id] as T | undefined,
        setData: async (taskId, data) => {
          await mine(taskId);
          return tasks.update(taskId, { ext: { [id]: data === undefined ? null : data } });
        },
      },
      storage: {
        get: (key, fallback) => readJson(store, storageKey(key), fallback),
        set: (key, value) => writeJson(store, storageKey(key), value),
        remove: (key) => store.remove(storageKey(key)),
      },
      contribute: {
        cardBadge: (fn) => contrib('badges', fn),
        editorSection: (section) => contrib('editorSections', section),
        settingsSection: (section) => contrib('settingsSections', section),
        homeCard: (card) => contrib('homeCards', card),
        taskAction: (action) => contrib('taskActions', action),
        view: (view) => contrib('views', view),
      },
    };
    return ctx;
  }

  private registry: ContributionsSnapshot = {
    badges: [],
    editorSections: [],
    settingsSections: [],
    homeCards: [],
    taskActions: [],
    views: [],
  };

  private rebuild() {
    const byOrder = (a: Owned<{ order?: number }>, b: Owned<{ order?: number }>) =>
      (a.item.order ?? 100) - (b.item.order ?? 100);
    this.snapshot = {
      badges: [...this.registry.badges],
      editorSections: [...this.registry.editorSections].sort(byOrder),
      settingsSections: [...this.registry.settingsSections].sort(byOrder),
      homeCards: [...this.registry.homeCards].sort(byOrder),
      taskActions: [...this.registry.taskActions],
      views: [...this.registry.views],
    };
    this.changed();
  }

  // --------------------------------------------------------- leitura pela UI

  private changed() {
    this.infoCache = null;
    for (const l of this.listeners) l();
  }

  subscribe = (fn: () => void): Unsubscribe => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getContributions = (): ContributionsSnapshot => this.snapshot;

  getInfo = (): ExtensionInfo[] => {
    if (!this.infoCache)
      this.infoCache = this.extensions.map((extension) => ({
        extension,
        source: this.sources.get(extension.manifest.id) ?? 'builtin',
        enabled: this.enabled.get(extension.manifest.id) ?? false,
        active: this.active.has(extension.manifest.id),
        error: this.errors.get(extension.manifest.id) ?? null,
      }));
    return this.infoCache;
  };

  contextFor(id: string): ExtensionContext | null {
    return this.active.get(id)?.ctx ?? null;
  }

  /** Selos de todas as extensões para um card (erros de uma não afetam as outras). */
  badgesFor(task: Task): (CardBadge & { key: string })[] {
    const out: (CardBadge & { key: string })[] = [];
    for (const { extensionId, item } of this.snapshot.badges) {
      try {
        const r = item(task);
        const list = r == null ? [] : Array.isArray(r) ? r : [r];
        list.forEach((b, i) => b?.label && out.push({ ...b, key: `${extensionId}:${i}:${b.label}` }));
      } catch (err) {
        console.error(`[ext:${extensionId}] erro em cardBadge`, err);
      }
    }
    return out;
  }
}
