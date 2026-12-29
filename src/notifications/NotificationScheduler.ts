import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { localDateTime, notificationTriggerAt } from '../core/deadline';
import type { Task, Unsubscribe, UserSettings } from '../core/types';

export type PermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

/**
 * Agenda as notificações de prazo no próprio aparelho (não precisa de
 * servidor nem internet). Sempre reconstrói tudo a partir das tarefas:
 * cancela o que estava pendente e agenda de novo, então editar, concluir,
 * excluir ou mudar a configuração geral se reflete na hora.
 */
export interface NotificationScheduler {
  readonly supported: boolean;
  sync(tasks: Task[], settings: UserSettings): void;
  permission(): Promise<PermissionState>;
  requestPermission(): Promise<PermissionState>;
  /** Android 12+: alarmes exatos ("Alarmes e lembretes"). */
  exactAlarms(): Promise<PermissionState>;
  openExactAlarmSettings(): Promise<PermissionState>;
  sendTest(): Promise<void>;
  /** Chamado quando o usuário toca numa notificação. */
  onOpenTask(fn: (taskId: string) => void): Unsubscribe;
}

const CHANNEL_ID = 'deadlines';
/** iOS mantém no máximo 64 notificações agendadas por app. */
const MAX_SCHEDULED = 60;
const TEST_ID = 1;

/** Id numérico estável (31 bits) a partir do UUID da tarefa. */
export function notificationId(taskId: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < taskId.length; i++) {
    h ^= taskId.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const id = (h >>> 1) & 0x7fffffff;
  return id <= TEST_ID ? id + 2 : id;
}

export function deadlineBody(task: Task, settings: UserSettings, now = new Date()): string {
  if (!task.dueDate) return '';
  const due = localDateTime(task.dueDate, task.dueTime ?? settings.notifications.allDayTime);
  const sameDay = due.toDateString() === now.toDateString();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const isTomorrow = due.toDateString() === tomorrow.toDateString();
  const day = sameDay
    ? 'hoje'
    : isTomorrow
      ? 'amanhã'
      : due.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  return task.dueTime ? `Prazo ${day} às ${task.dueTime}` : `Prazo ${day}`;
}

export class CapacitorNotificationScheduler implements NotificationScheduler {
  readonly supported = Capacitor.isNativePlatform();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> = Promise.resolve();
  private channelReady = false;
  private openListeners = new Set<(id: string) => void>();
  private listenerAttached = false;

  sync(tasks: Task[], settings: UserSettings): void {
    if (!this.supported) return;
    // Agrupa várias mudanças seguidas numa única reprogramação.
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.running = this.running
        .then(() => this.reschedule(tasks, settings))
        .catch((err) => console.error('[notificações] falha ao agendar', err));
    }, 400);
  }

  private async ensureChannel() {
    if (this.channelReady || Capacitor.getPlatform() !== 'android') return;
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Prazos das tarefas',
      description: 'Avisos quando uma tarefa está perto da data limite',
      importance: 4,
      visibility: 1,
    });
    this.channelReady = true;
  }

  private async reschedule(tasks: Task[], settings: UserSettings) {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length)
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });

    if (!settings.notifications.enabled) return;
    if ((await this.permission()) !== 'granted') return;
    await this.ensureChannel();

    const now = Date.now() + 5_000;
    const upcoming = tasks
      .map((task) => ({ task, at: notificationTriggerAt(task, settings.notifications) }))
      .filter((x): x is { task: Task; at: Date } => x.at != null && x.at.getTime() > now)
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .slice(0, MAX_SCHEDULED);
    if (!upcoming.length) return;

    // Sem permissão de alarme exato, agenda como inexato em vez de abrir
    // a tela de configurações a cada sincronização.
    const exact = (await this.exactAlarms()) === 'granted';

    await LocalNotifications.schedule({
      notifications: upcoming.map(({ task, at }) => ({
        id: notificationId(task.id),
        title: task.title,
        body: deadlineBody(task, settings),
        schedule: { at, allowWhileIdle: true },
        channelId: CHANNEL_ID,
        isExactNotification: exact,
        extra: { taskId: task.id },
      })),
    });
  }

  async permission(): Promise<PermissionState> {
    if (!this.supported) return 'unsupported';
    const { display } = await LocalNotifications.checkPermissions();
    return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt';
  }

  async requestPermission(): Promise<PermissionState> {
    if (!this.supported) return 'unsupported';
    const { display } = await LocalNotifications.requestPermissions();
    return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt';
  }

  async exactAlarms(): Promise<PermissionState> {
    if (Capacitor.getPlatform() !== 'android') return 'granted';
    const { exact_alarm } = await LocalNotifications.checkExactNotificationSetting();
    return exact_alarm === 'granted' ? 'granted' : 'denied';
  }

  async openExactAlarmSettings(): Promise<PermissionState> {
    if (Capacitor.getPlatform() !== 'android') return 'granted';
    const { exact_alarm } = await LocalNotifications.changeExactNotificationSetting();
    return exact_alarm === 'granted' ? 'granted' : 'denied';
  }

  async sendTest(): Promise<void> {
    if (!this.supported) return;
    if ((await this.requestPermission()) !== 'granted') return;
    await this.ensureChannel();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_ID,
          title: 'Auctoritas',
          body: 'As notificações de prazo estão funcionando.',
          schedule: { at: new Date(Date.now() + 3_000), allowWhileIdle: true },
          channelId: CHANNEL_ID,
          isExactNotification: false,
        },
      ],
    });
  }

  onOpenTask(fn: (taskId: string) => void): Unsubscribe {
    this.openListeners.add(fn);
    if (this.supported && !this.listenerAttached) {
      this.listenerAttached = true;
      LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
        const taskId = action.notification.extra?.taskId;
        if (typeof taskId === 'string') for (const l of this.openListeners) l(taskId);
      });
    }
    return () => this.openListeners.delete(fn);
  }
}
