/**
 * Modelo de dados central do Auctoritas.
 *
 * Pensado para ser um "documento" (Firestore/NoSQL): campos fixos do núcleo +
 * `ext`, onde cada módulo guarda os próprios dados sem mexer no esquema base.
 */

/** Data no formato 'YYYY-MM-DD' (data local, sem fuso horário). */
export type LocalDate = string;

/** Data e hora em ISO 8601 UTC, ex.: '2026-12-29T19:31:00.000Z'. */
export type IsoTimestamp = string;

export const TASK_SCHEMA_VERSION = 1;

export interface Task {
  id: string;
  /** Quem criou a tarefa. */
  ownerId: string;
  /**
   * Usuários com acesso à tarefa (sempre inclui o dono).
   * Já existe para o compartilhamento futuro: no Firestore a consulta vira
   * `where('memberIds', 'array-contains', uid)`.
   */
  memberIds: string[];
  title: string;
  description: string;
  /** Data limite para realizar a tarefa, ou null se não tiver. */
  dueDate: LocalDate | null;
  done: boolean;
  /** Data de criação (não aparece na lista, só no detalhe). */
  createdAt: IsoTimestamp;
  /** Última alteração — usada para resolver conflitos na sincronização. */
  updatedAt: IsoTimestamp;
  /**
   * Exclusão lógica ("tombstone"). A tarefa some da interface, mas a exclusão
   * consegue ser propagada para outros aparelhos na sincronização.
   */
  deletedAt: IsoTimestamp | null;
  /** Dados de módulos/extensões, indexados pelo id do módulo. */
  ext: Record<string, unknown>;
  schemaVersion: number;
}

export interface NewTaskInput {
  title: string;
  description?: string;
  dueDate?: LocalDate | null;
}

export type TaskPatch = Partial<
  Pick<Task, 'title' | 'description' | 'dueDate' | 'done'>
>;

export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: IsoTimestamp;
}

export type Unsubscribe = () => void;
