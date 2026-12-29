import type { AppEventBus } from '../../core/events';
import { newId, nowIso } from '../../core/ids';
import {
  TASK_SCHEMA_VERSION,
  type NewTaskInput,
  type Task,
  type TaskPatch,
  type Unsubscribe,
} from '../../core/types';
import { readJson, writeJson, type KeyValueStore } from '../storage';
import {
  mergeExt,
  migrateTask,
  normalizePatch,
  normalizeTitle,
  sortTasks,
  TITLE_MAX,
  type TaskRepository,
} from '../TaskRepository';

const KEY = 'tasks.v1';

/**
 * Tarefas guardadas só no aparelho.
 * Já grava os mesmos campos que a versão em nuvem vai precisar
 * (ids UUID, updatedAt, deletedAt, memberIds), então migrar depois é só
 * enviar os documentos.
 */
export class LocalTaskRepository implements TaskRepository {
  private cache: Task[] | null = null;
  private listeners = new Set<{ userId: string; fn: (t: Task[]) => void }>();
  /** Serializa escritas para não perder alterações feitas em sequência rápida. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private store: KeyValueStore,
    private events?: AppEventBus,
  ) {}

  private async all(): Promise<Task[]> {
    if (!this.cache) {
      const raw = await readJson<Task[]>(this.store, KEY, []);
      this.cache = raw.map(migrateTask);
    }
    return this.cache;
  }

  private mutate<T>(fn: (tasks: Task[]) => T | Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const tasks = await this.all();
      const result = await fn(tasks);
      await writeJson(this.store, KEY, tasks);
      this.notify();
      return result;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  private visibleFor(tasks: Task[], userId: string): Task[] {
    return sortTasks(
      tasks.filter((t) => t.deletedAt == null && t.memberIds.includes(userId)),
    );
  }

  private notify() {
    const tasks = this.cache ?? [];
    for (const l of this.listeners) l.fn(this.visibleFor(tasks, l.userId));
  }

  async list(userId: string): Promise<Task[]> {
    return this.visibleFor(await this.all(), userId);
  }

  async get(id: string): Promise<Task | null> {
    const task = (await this.all()).find((t) => t.id === id);
    return task && task.deletedAt == null ? structuredClone(task) : null;
  }

  async create(userId: string, input: NewTaskInput): Promise<Task> {
    const clean = normalizePatch({ ...input, title: normalizeTitle(input.title) });
    const now = nowIso();
    const { ext, ...fields } = clean;
    const task: Task = {
      ...migrateTask({ id: newId(), ownerId: userId }),
      ...fields,
      ext: mergeExt({}, ext ?? {}),
      done: false,
      memberIds: [userId],
      createdAt: now,
      updatedAt: now,
      schemaVersion: TASK_SCHEMA_VERSION,
    };
    return this.mutate((tasks) => {
      tasks.push(task);
      this.events?.emit('task.created', { task: structuredClone(task) });
      return structuredClone(task);
    });
  }

  async update(id: string, patch: TaskPatch): Promise<Task> {
    return this.mutate((tasks) => {
      const i = tasks.findIndex((t) => t.id === id && t.deletedAt == null);
      if (i < 0) throw new Error('Tarefa não encontrada.');
      const previous = tasks[i];
      const { ext, ...fields } = normalizePatch(patch, previous);
      const updated: Task = {
        ...previous,
        ...fields,
        ext: ext ? mergeExt(previous.ext, ext) : previous.ext,
        updatedAt: nowIso(),
      };
      tasks[i] = updated;
      this.events?.emit('task.updated', {
        task: structuredClone(updated),
        previous: structuredClone(previous),
      });
      return structuredClone(updated);
    });
  }

  async duplicate(id: string): Promise<Task> {
    return this.mutate((tasks) => {
      const source = tasks.find((t) => t.id === id && t.deletedAt == null);
      if (!source) throw new Error('Tarefa não encontrada.');
      const now = nowIso();
      const suffix = ' (cópia)';
      const copy: Task = {
        ...structuredClone(source),
        id: newId(),
        title: source.title.slice(0, TITLE_MAX - suffix.length) + suffix,
        items: source.items.map((it) => ({ ...it, id: newId() })),
        done: false,
        pinned: false,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      tasks.push(copy);
      this.events?.emit('task.created', { task: structuredClone(copy) });
      return structuredClone(copy);
    });
  }

  async remove(id: string): Promise<void> {
    return this.mutate((tasks) => {
      const i = tasks.findIndex((t) => t.id === id && t.deletedAt == null);
      if (i < 0) return;
      const now = nowIso();
      const deleted: Task = { ...tasks[i], deletedAt: now, updatedAt: now };
      tasks[i] = deleted;
      this.events?.emit('task.deleted', { task: structuredClone(deleted) });
    });
  }

  subscribe(userId: string, fn: (tasks: Task[]) => void): Unsubscribe {
    const entry = { userId, fn };
    this.listeners.add(entry);
    this.list(userId).then((tasks) => {
      if (this.listeners.has(entry)) fn(tasks);
    });
    return () => this.listeners.delete(entry);
  }
}
