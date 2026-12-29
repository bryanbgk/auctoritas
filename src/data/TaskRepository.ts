import { newId } from '../core/ids';
import {
  TASK_COLORS,
  TASK_SCHEMA_VERSION,
  type ChecklistItem,
  type NewTaskInput,
  type SortMode,
  type Task,
  type TaskColor,
  type TaskNotification,
  type TaskPatch,
  type Unsubscribe,
} from '../core/types';

/**
 * Contrato de acesso às tarefas. A interface do app só conhece isto.
 *
 * - Hoje: LocalTaskRepository (dados só no aparelho).
 * - Depois: FirestoreTaskRepository (nuvem + cache offline do Firestore),
 *   trocado em src/app/services.ts sem alterar telas.
 *
 * `subscribe` existe porque no Firestore as mudanças chegam em tempo real
 * (outro aparelho, tarefa compartilhada); a versão local imita isso.
 */
export interface TaskRepository {
  /** Tarefas visíveis para o usuário (sem as excluídas). */
  list(userId: string): Promise<Task[]>;
  get(id: string): Promise<Task | null>;
  create(userId: string, input: NewTaskInput): Promise<Task>;
  update(id: string, patch: TaskPatch): Promise<Task>;
  /** Cria uma cópia da tarefa (novo id e nova data de criação). */
  duplicate(id: string): Promise<Task>;
  /** Exclusão lógica (marca deletedAt). */
  remove(id: string): Promise<void>;
  subscribe(userId: string, listener: (tasks: Task[]) => void): Unsubscribe;
}

export class ValidationError extends Error {
  constructor(
    public field: string,
    message: string,
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}

export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 5000;
export const ITEM_MAX = 500;
export const ITEMS_MAX = 200;
export const TAG_MAX = 30;
export const TAGS_MAX = 20;
export const OFFSET_MAX_MINUTES = 60 * 24 * 30;
/** Tamanho máximo (JSON) dos dados de UMA extensão numa tarefa. */
export const EXT_DATA_MAX_BYTES = 20_000;
const EXT_ID_RE = /^[a-z0-9][a-z0-9.-]{1,63}$/;

const LOCAL_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function normalizeTitle(title: string): string {
  const t = title.trim();
  if (!t) throw new ValidationError('title', 'Informe um título.');
  if (t.length > TITLE_MAX)
    throw new ValidationError('title', `O título pode ter até ${TITLE_MAX} caracteres.`);
  return t;
}

export function normalizeDescription(description: string | undefined): string {
  const d = (description ?? '').trim();
  if (d.length > DESCRIPTION_MAX)
    throw new ValidationError(
      'description',
      `A descrição pode ter até ${DESCRIPTION_MAX} caracteres.`,
    );
  return d;
}

export function normalizeDueDate(dueDate: string | null | undefined): string | null {
  if (dueDate == null || dueDate === '') return null;
  if (!LOCAL_DATE_RE.test(dueDate) || Number.isNaN(Date.parse(dueDate)))
    throw new ValidationError('dueDate', 'Data limite inválida.');
  return dueDate;
}

export function isValidTime(time: string): boolean {
  return LOCAL_TIME_RE.test(time);
}

export function normalizeDueTime(dueTime: string | null | undefined): string | null {
  if (dueTime == null || dueTime === '') return null;
  // Alguns teclados devolvem 'HH:mm:ss'.
  const t = dueTime.slice(0, 5);
  if (!isValidTime(t)) throw new ValidationError('dueTime', 'Horário inválido.');
  return t;
}

export function normalizeItems(items: ChecklistItem[] | undefined): ChecklistItem[] {
  const out: ChecklistItem[] = [];
  for (const item of items ?? []) {
    const text = (item.text ?? '').trim();
    if (!text) continue;
    if (text.length > ITEM_MAX)
      throw new ValidationError('items', `Cada item pode ter até ${ITEM_MAX} caracteres.`);
    out.push({ id: item.id || newId(), text, done: !!item.done });
  }
  if (out.length > ITEMS_MAX)
    throw new ValidationError('items', `A lista pode ter até ${ITEMS_MAX} itens.`);
  return out;
}

export function normalizeTag(tag: string): string {
  return tag.trim().replace(/^#+/, '').replace(/\s+/g, ' ').slice(0, TAG_MAX);
}

export function normalizeTags(tags: string[] | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags ?? []) {
    const tag = normalizeTag(raw);
    const key = tag.toLocaleLowerCase('pt-BR');
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  if (out.length > TAGS_MAX)
    throw new ValidationError('tags', `Use no máximo ${TAGS_MAX} tags por tarefa.`);
  return out;
}

export function normalizeColor(color: string | null | undefined): TaskColor | null {
  if (color == null || color === '') return null;
  if (!(TASK_COLORS as readonly string[]).includes(color))
    throw new ValidationError('color', 'Cor inválida.');
  return color as TaskColor;
}

export function normalizeNotification(n: TaskNotification | undefined): TaskNotification {
  if (!n || n.mode === 'default') return { mode: 'default' };
  if (n.mode === 'off') return { mode: 'off' };
  const offset = Math.round(Number(n.offsetMinutes));
  if (!Number.isFinite(offset) || offset < 0 || offset > OFFSET_MAX_MINUTES)
    throw new ValidationError('notification', 'Antecedência da notificação inválida.');
  return { mode: 'custom', offsetMinutes: offset };
}

export function normalizeExtPatch(ext: Record<string, unknown>): Record<string, unknown> {
  if (typeof ext !== 'object' || ext == null || Array.isArray(ext))
    throw new ValidationError('ext', 'Dados de extensão inválidos.');
  const out: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(ext)) {
    if (!EXT_ID_RE.test(id)) throw new ValidationError('ext', `Id de extensão inválido: ${id}`);
    if (value === undefined) continue;
    const json = JSON.stringify(value);
    if (json === undefined) throw new ValidationError('ext', `Dados da extensão ${id} não são JSON.`);
    if (json.length > EXT_DATA_MAX_BYTES)
      throw new ValidationError('ext', `Dados da extensão ${id} passam de ${EXT_DATA_MAX_BYTES} bytes.`);
    out[id] = JSON.parse(json);
  }
  return out;
}

/** Aplica um patch de `ext` (null remove a chave). */
export function mergeExt(current: Record<string, unknown>, patch: Record<string, unknown>) {
  const next = { ...current };
  for (const [id, value] of Object.entries(patch)) {
    if (value === null) delete next[id];
    else next[id] = value;
  }
  return next;
}

/** Valida e normaliza um patch; regra: sem data limite não existe horário. */
export function normalizePatch(patch: TaskPatch, current?: Task): TaskPatch {
  const clean: TaskPatch = {};
  if (patch.kind !== undefined) clean.kind = patch.kind === 'checklist' ? 'checklist' : 'note';
  if (patch.title !== undefined) clean.title = normalizeTitle(patch.title);
  if (patch.description !== undefined)
    clean.description = normalizeDescription(patch.description);
  if (patch.items !== undefined) clean.items = normalizeItems(patch.items);
  if (patch.dueDate !== undefined) clean.dueDate = normalizeDueDate(patch.dueDate);
  if (patch.dueTime !== undefined) clean.dueTime = normalizeDueTime(patch.dueTime);
  if (patch.done !== undefined) clean.done = !!patch.done;
  if (patch.pinned !== undefined) clean.pinned = !!patch.pinned;
  if (patch.color !== undefined) clean.color = normalizeColor(patch.color);
  if (patch.tags !== undefined) clean.tags = normalizeTags(patch.tags);
  if (patch.notification !== undefined)
    clean.notification = normalizeNotification(patch.notification);
  if (patch.ext !== undefined) clean.ext = normalizeExtPatch(patch.ext);

  const finalDate = clean.dueDate !== undefined ? clean.dueDate : current?.dueDate ?? null;
  if (finalDate == null && (clean.dueTime || current?.dueTime)) clean.dueTime = null;
  return clean;
}

/**
 * Converte registros de versões anteriores (v1) para o formato atual.
 * Roda ao ler do armazenamento; campos novos recebem valores padrão.
 */
export function migrateTask(raw: Partial<Task> & { id: string }): Task {
  return {
    id: raw.id,
    ownerId: raw.ownerId ?? '',
    memberIds: raw.memberIds ?? (raw.ownerId ? [raw.ownerId] : []),
    kind: raw.kind ?? 'note',
    title: raw.title ?? '',
    description: raw.description ?? '',
    items: raw.items ?? [],
    dueDate: raw.dueDate ?? null,
    dueTime: raw.dueTime ?? null,
    done: raw.done ?? false,
    pinned: raw.pinned ?? false,
    color: raw.color ?? null,
    tags: raw.tags ?? [],
    notification: raw.notification ?? { mode: 'default' },
    createdAt: raw.createdAt ?? new Date(0).toISOString(),
    updatedAt: raw.updatedAt ?? raw.createdAt ?? new Date(0).toISOString(),
    deletedAt: raw.deletedAt ?? null,
    ext: raw.ext ?? {},
    schemaVersion: TASK_SCHEMA_VERSION,
  };
}

/** Chave de ordenação do prazo: 'YYYY-MM-DD HH:mm' (sem horário = fim do dia). */
export function deadlineKey(task: Pick<Task, 'dueDate' | 'dueTime'>): string | null {
  if (!task.dueDate) return null;
  return `${task.dueDate} ${task.dueTime ?? '23:59:59'}`;
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

export const SORT_LABELS: Record<SortMode, string> = {
  smart: 'Prazo e criação',
  created_desc: 'Criadas recentemente',
  created_asc: 'Criadas há mais tempo',
  updated_desc: 'Alteradas recentemente',
  title: 'Título (A–Z)',
};

/**
 * Ordena as tarefas. Concluídas sempre vão para o fim.
 * 'smart' (padrão): prazo mais próximo primeiro (sem prazo no fim),
 * empate pela data de criação mais recente.
 * Tarefas fixadas são separadas pela interface, não aqui.
 */
export function sortTasks(tasks: Task[], mode: SortMode = 'smart'): Task[] {
  const byCreatedDesc = (a: Task, b: Task) =>
    a.createdAt === b.createdAt ? 0 : a.createdAt < b.createdAt ? 1 : -1;

  const compare: Record<SortMode, (a: Task, b: Task) => number> = {
    smart: (a, b) => {
      const ka = deadlineKey(a);
      const kb = deadlineKey(b);
      if (ka !== kb) {
        if (ka == null) return 1;
        if (kb == null) return -1;
        return ka < kb ? -1 : 1;
      }
      return byCreatedDesc(a, b);
    },
    created_desc: byCreatedDesc,
    created_asc: (a, b) => -byCreatedDesc(a, b),
    updated_desc: (a, b) =>
      a.updatedAt === b.updatedAt ? byCreatedDesc(a, b) : a.updatedAt < b.updatedAt ? 1 : -1,
    title: (a, b) => collator.compare(a.title, b.title) || byCreatedDesc(a, b),
  };

  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return compare[mode](a, b);
  });
}
