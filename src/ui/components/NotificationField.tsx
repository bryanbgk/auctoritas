import { Bell, BellOff } from 'lucide-react';
import { notificationTriggerAt, OFFSET_OPTIONS, offsetLabel } from '../../core/deadline';
import type { NotificationSettings, Task, TaskNotification } from '../../core/types';

interface Props {
  value: TaskNotification;
  onChange: (n: TaskNotification) => void;
  settings: NotificationSettings;
  /** Rascunho da tarefa, para calcular quando o aviso vai disparar. */
  draft: Task;
}

function encode(n: TaskNotification): string {
  return n.mode === 'custom' ? `custom:${n.offsetMinutes}` : n.mode;
}

function decode(v: string): TaskNotification {
  if (v === 'off') return { mode: 'off' };
  if (v.startsWith('custom:')) return { mode: 'custom', offsetMinutes: Number(v.slice(7)) };
  return { mode: 'default' };
}

export function NotificationField({ value, onChange, settings, draft }: Props) {
  if (!draft.dueDate) {
    return <p className="hint-line muted">Defina uma data limite para receber o aviso de prazo.</p>;
  }

  const options = [...OFFSET_OPTIONS];
  if (value.mode === 'custom' && !options.some((o) => o.minutes === value.offsetMinutes))
    options.push({ minutes: value.offsetMinutes, label: offsetLabel(value.offsetMinutes) });

  const at = notificationTriggerAt(draft, settings);
  const off = !settings.enabled || value.mode === 'off';

  return (
    <div className="notif-field">
      <div className="select-wrap">
        {off ? <BellOff size={18} aria-hidden="true" /> : <Bell size={18} aria-hidden="true" />}
        <select
          value={encode(value)}
          aria-label="Notificação de prazo"
          onChange={(e) => onChange(decode(e.target.value))}
        >
          <option value="default">Padrão ({offsetLabel(settings.defaultOffsetMinutes).toLowerCase()})</option>
          {options.map((o) => (
            <option key={o.minutes} value={`custom:${o.minutes}`}>
              {o.label}
            </option>
          ))}
          <option value="off">Sem notificação</option>
        </select>
      </div>
      <p className="hint-line muted">
        {!settings.enabled
          ? 'As notificações estão desligadas nas configurações.'
          : value.mode === 'off'
            ? 'Esta tarefa não vai notificar.'
            : at
              ? `Aviso em ${at.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` +
                (at.getTime() < Date.now() ? ' (já passou)' : '') +
                (!draft.dueTime ? ` · sem horário, conta como ${settings.allDayTime}` : '')
              : ''}
      </p>
    </div>
  );
}
