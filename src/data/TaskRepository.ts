import type {
  NewTaskInput,
  Task,
  TaskPatch,
  Unsubscribe,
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
const LOCAL_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeTitle(title: string): string {
  const t = title.trim();
  if (!t) throw new ValidationError('title', 'Informe um título.');
  if (t.length > TITLE_MAX)
    throw new ValidationError(
      'title',
      `O título pode ter até ${TITLE_MAX} caracteres.`,
    );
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

export function normalizeDueDate(
  dueDate: string | null | undefined,
): string | null {
  if (dueDate == null || dueDate === '') return null;
  if (!LOCAL_DATE_RE.test(dueDate) || Number.isNaN(Date.parse(dueDate)))
    throw new ValidationError('dueDate', 'Data limite inválida.');
  return dueDate;
}

/** Ordem padrão: pendentes primeiro, por data limite (sem data vai pro fim), depois mais recentes. */
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.dueDate !== b.dueDate) {
      if (a.dueDate == null) return 1;
      if (b.dueDate == null) return -1;
      return a.dueDate < b.dueDate ? -1 : 1;
    }
    return a.createdAt < b.createdAt ? 1 : -1;
  });
}
