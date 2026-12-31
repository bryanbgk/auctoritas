import type { AuthService } from '../auth/AuthService';
import { LocalAuthService } from '../auth/LocalAuthService';
import { EventBus, type AppEventBus, type AppEvents } from '../core/events';
import { LocalTaskRepository } from '../data/local/LocalTaskRepository';
import { LocalSettingsRepository, type SettingsRepository } from '../data/SettingsRepository';
import { PreferencesStore } from '../data/storage';
import type { TaskRepository } from '../data/TaskRepository';
import { ExtensionHost } from '../extensions/ExtensionHost';
import { BUILTIN_EXTENSIONS } from '../extensions';
import { ExtensionUpdates } from '../extensions/external/ExtensionUpdates';
import { ExternalExtensions } from '../extensions/external/ExternalExtensions';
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
  /** Extensões externas instaladas (catálogo oficial ou URL de desenvolvimento). */
  externals: ExternalExtensions;
  /** Versões novas, no catálogo oficial, das extensões instaladas. */
  updates: ExtensionUpdates;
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
  const extensions = new ExtensionHost(BUILTIN_EXTENSIONS, { tasks, events, store });
  const externals = new ExternalExtensions(store, extensions);
  return {
    events,
    auth: new LocalAuthService(store, events),
    tasks,
    settings: new LocalSettingsRepository(store),
    notifications: new CapacitorNotificationScheduler(),
    extensions,
    externals,
    updates: new ExtensionUpdates(store, externals),
  };
}
