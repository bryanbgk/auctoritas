import type { NotificationSettings, Task } from './types';

/** Monta um Date local a partir de 'YYYY-MM-DD' e 'HH:mm'. */
export function localDateTime(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

/** Antecedência efetiva da notificação desta tarefa, ou null se não notifica. */
export function effectiveOffset(task: Task, settings: NotificationSettings): number | null {
  if (!settings.enabled) return null;
  switch (task.notification.mode) {
    case 'off':
      return null;
    case 'custom':
      return task.notification.offsetMinutes;
    default:
      return settings.defaultOffsetMinutes;
  }
}

/**
 * Momento em que a notificação de prazo deve disparar.
 * - Com horário: prazo = data + horário.
 * - Sem horário: prazo = data às `allDayTime` (ex.: 09:00 do dia limite).
 * Disparo = prazo − antecedência. Concluídas/excluídas/sem data: null.
 */
export function notificationTriggerAt(task: Task, settings: NotificationSettings): Date | null {
  if (task.done || task.deletedAt || !task.dueDate) return null;
  const offset = effectiveOffset(task, settings);
  if (offset == null) return null;
  const base = localDateTime(task.dueDate, task.dueTime ?? settings.allDayTime);
  return new Date(base.getTime() - offset * 60_000);
}

export const OFFSET_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 0, label: 'No horário do prazo' },
  { minutes: 5, label: '5 minutos antes' },
  { minutes: 15, label: '15 minutos antes' },
  { minutes: 30, label: '30 minutos antes' },
  { minutes: 60, label: '1 hora antes' },
  { minutes: 120, label: '2 horas antes' },
  { minutes: 180, label: '3 horas antes' },
  { minutes: 60 * 24, label: '1 dia antes' },
  { minutes: 60 * 24 * 2, label: '2 dias antes' },
  { minutes: 60 * 24 * 7, label: '1 semana antes' },
];

export function offsetLabel(minutes: number): string {
  const known = OFFSET_OPTIONS.find((o) => o.minutes === minutes);
  if (known) return known.label;
  if (minutes % (60 * 24) === 0) return `${minutes / (60 * 24)} dias antes`;
  if (minutes % 60 === 0) return `${minutes / 60} horas antes`;
  return `${minutes} minutos antes`;
}
