import { localDateTime } from '../core/deadline';
import { todayLocal } from '../core/ids';
import type { Task } from '../core/types';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function parseLocal(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function shortDate(date: string, withYear: boolean): string {
  const d = parseLocal(date);
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return withYear ? `${base} ${d.getFullYear()}` : base;
}

export type DueState = 'overdue' | 'today' | 'soon' | 'later';

/** Rótulo curto do prazo para os cards: "Hoje 14:00", "Amanhã", "Atrasada · 28 dez". */
export function describeDue(
  task: Pick<Task, 'dueDate' | 'dueTime'>,
  now = new Date(),
): { label: string; state: DueState } | null {
  if (!task.dueDate) return null;
  const { dueDate, dueTime } = task;
  const today = todayLocal(now);
  const diffDays = Math.round(
    (parseLocal(dueDate).getTime() - parseLocal(today).getTime()) / 86_400_000,
  );
  const sameYear = parseLocal(dueDate).getFullYear() === now.getFullYear();
  const time = dueTime ? ` ${dueTime}` : '';

  const overdue =
    diffDays < 0 || (diffDays === 0 && dueTime != null && localDateTime(dueDate, dueTime) < now);
  if (overdue) {
    const when = diffDays === 0 ? `hoje${time}` : shortDate(dueDate, !sameYear) + time;
    return { label: `Atrasada · ${when}`, state: 'overdue' };
  }
  if (diffDays === 0) return { label: `Hoje${time}`, state: 'today' };
  if (diffDays === 1) return { label: `Amanhã${time}`, state: 'soon' };
  if (diffDays < 7) {
    const weekday = parseLocal(dueDate).toLocaleDateString('pt-BR', { weekday: 'short' });
    return { label: `${weekday.replace('.', '')}, ${shortDate(dueDate, false)}${time}`, state: 'soon' };
  }
  return { label: shortDate(dueDate, !sameYear) + time, state: 'later' };
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const COLOR_LABELS: Record<string, string> = {
  red: 'Vermelho',
  orange: 'Laranja',
  yellow: 'Amarelo',
  green: 'Verde',
  teal: 'Verde-água',
  blue: 'Azul',
  purple: 'Roxo',
  pink: 'Rosa',
  brown: 'Marrom',
  gray: 'Cinza',
};

/** Texto pesquisável da tarefa (título, descrição, itens e tags). */
export function searchableText(task: Task): string {
  return [task.title, task.description, ...task.items.map((i) => i.text), ...task.tags]
    .join('\n')
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizeQuery(q: string): string {
  return q.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
