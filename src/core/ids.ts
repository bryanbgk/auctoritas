import { randomUUID } from './crypto';

/** Id único gerado no aparelho (funciona offline e não colide entre aparelhos). */
export function newId(): string {
  return randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Data de hoje no fuso do aparelho, como 'YYYY-MM-DD'. */
export function todayLocal(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
