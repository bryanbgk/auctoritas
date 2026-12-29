import type { AuthService } from '../auth/AuthService';
import { LocalAuthService } from '../auth/LocalAuthService';
import { EventBus, type AppEventBus, type AppEvents } from '../core/events';
import { LocalTaskRepository } from '../data/local/LocalTaskRepository';
import { LocalSettingsRepository, type SettingsRepository } from '../data/SettingsRepository';
import { PreferencesStore } from '../data/storage';
import type { TaskRepository } from '../data/TaskRepository';
import { ExtensionHost } from '../extensions/ExtensionHost';
import { BUILTIN_EXTENSIONS } from '../extensions';
import {
  CapacitorNotificationScheduler,
  type NotificationScheduler,
} from '../notifications/NotificationScheduler';

export interface Services {
  events: AppEventBus;
  auth: AuthService;
  tasks: TaskRepository;
  settings: SettingsRepository;
  notifications: NotificationScheduler;
  extensions: ExtensionHost;
}

/**
 * Único lugar que decide QUAL implementação o app usa.
 * Para ligar a nuvem, troque aqui por FirebaseAuthService,
 * FirestoreTaskRepository e um SettingsRepository no Firestore
 * (ver docs/ARQUITETURA.md).
 */
export function createServices(): Services {
  const events: AppEventBus = new EventBus<AppEvents>();
  const store = new PreferencesStore();
  const tasks = new LocalTaskRepository(store, events);
  return {
    events,
    auth: new LocalAuthService(store, events),
    tasks,
    settings: new LocalSettingsRepository(store),
    notifications: new CapacitorNotificationScheduler(),
    extensions: new ExtensionHost(BUILTIN_EXTENSIONS, { tasks, events, store }),
  };
}
