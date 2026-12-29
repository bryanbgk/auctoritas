import type { Task, Unsubscribe, User } from './types';

/**
 * Barramento de eventos do app. Hoje só o núcleo usa; quando os módulos
 * chegarem, eles assinam estes mesmos eventos pela API do host.
 */
export interface AppEvents {
  'task.created': { task: Task };
  'task.updated': { task: Task; previous: Task };
  'task.deleted': { task: Task };
  'auth.changed': { user: User | null };
}

type Handler<T> = (payload: T) => void;

export class EventBus<E extends object> {
  private handlers = new Map<keyof E, Set<Handler<never>>>();

  on<K extends keyof E>(event: K, handler: Handler<E[K]>): Unsubscribe {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => set.delete(handler as Handler<never>);
  }

  emit<K extends keyof E>(event: K, payload: E[K]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const handler of [...set]) {
      try {
        (handler as Handler<E[K]>)(payload);
      } catch (err) {
        // Um ouvinte com erro não pode derrubar os outros.
        console.error(`[events] erro em ouvinte de "${String(event)}"`, err);
      }
    }
  }
}

export type AppEventBus = EventBus<AppEvents>;
