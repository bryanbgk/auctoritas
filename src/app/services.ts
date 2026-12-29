import type { AuthService } from '../auth/AuthService';
import { LocalAuthService } from '../auth/LocalAuthService';
import { EventBus, type AppEventBus, type AppEvents } from '../core/events';
import { LocalTaskRepository } from '../data/local/LocalTaskRepository';
import { PreferencesStore } from '../data/storage';
import type { TaskRepository } from '../data/TaskRepository';

export interface Services {
  events: AppEventBus;
  auth: AuthService;
  tasks: TaskRepository;
}

/**
 * Único lugar que decide QUAL implementação o app usa.
 * Para ligar a nuvem, troque aqui por FirebaseAuthService e
 * FirestoreTaskRepository (ver docs/ARQUITETURA.md).
 */
export function createServices(): Services {
  const events: AppEventBus = new EventBus<AppEvents>();
  const store = new PreferencesStore();
  return {
    events,
    auth: new LocalAuthService(store, events),
    tasks: new LocalTaskRepository(store, events),
  };
}
