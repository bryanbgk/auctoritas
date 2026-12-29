import { todayLocal } from '../core/ids';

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

export function describeDue(
  dueDate: string,
  now = new Date(),
): { label: string; state: DueState } {
  const today = todayLocal(now);
  const diffDays = Math.round(
    (parseLocal(dueDate).getTime() - parseLocal(today).getTime()) / 86_400_000,
  );
  const sameYear = parseLocal(dueDate).getFullYear() === now.getFullYear();
  if (diffDays < 0) return { label: `Atrasada · ${shortDate(dueDate, !sameYear)}`, state: 'overdue' };
  if (diffDays === 0) return { label: 'Hoje', state: 'today' };
  if (diffDays === 1) return { label: 'Amanhã', state: 'soon' };
  if (diffDays < 7) return { label: shortDate(dueDate, false), state: 'soon' };
  return { label: shortDate(dueDate, !sameYear), state: 'later' };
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
