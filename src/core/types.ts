/**
 * Modelo de dados central do Auctoritas.
 *
 * Pensado para ser um "documento" (Firestore/NoSQL): campos fixos do núcleo +
 * `ext`, onde cada módulo guarda os próprios dados sem mexer no esquema base.
 */

/** Data no formato 'YYYY-MM-DD' (data local, sem fuso horário). */
export type LocalDate = string;

/** Horário local no formato 'HH:mm' (24 h). */
export type LocalTime = string;

/** Data e hora em ISO 8601 UTC, ex.: '2026-12-29T19:31:00.000Z'. */
export type IsoTimestamp = string;

export const TASK_SCHEMA_VERSION = 2;

export const TASK_COLORS = [
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'brown',
  'gray',
] as const;
export type TaskColor = (typeof TASK_COLORS)[number];

/** 'note' = texto livre (descrição); 'checklist' = lista de itens marcáveis. */
export type TaskKind = 'note' | 'checklist';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

/**
 * Notificação de prazo da tarefa.
 * - default: segue a configuração geral do usuário
 * - custom:  antecedência própria (minutos antes do prazo)
 * - off:     sem notificação para esta tarefa
 */
export type TaskNotification =
  | { mode: 'default' }
  | { mode: 'off' }
  | { mode: 'custom'; offsetMinutes: number };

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
  kind: TaskKind;
  title: string;
  /** Texto da tarefa (usado quando kind = 'note'; mantido ao virar lista). */
  description: string;
  /** Itens da lista (usado quando kind = 'checklist'). */
  items: ChecklistItem[];
  /** Data limite para realizar a tarefa, ou null se não tiver. */
  dueDate: LocalDate | null;
  /** Horário limite (opcional; só existe se houver dueDate). */
  dueTime: LocalTime | null;
  done: boolean;
  pinned: boolean;
  color: TaskColor | null;
  /** Tags, sem '#', comparadas sem diferenciar maiúsculas. */
  tags: string[];
  notification: TaskNotification;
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

export type EditableTaskFields = Pick<
  Task,
  | 'kind'
  | 'title'
  | 'description'
  | 'items'
  | 'dueDate'
  | 'dueTime'
  | 'done'
  | 'pinned'
  | 'color'
  | 'tags'
  | 'notification'
>;

export type NewTaskInput = Pick<EditableTaskFields, 'title'> &
  Partial<Omit<EditableTaskFields, 'title' | 'done'>> & {
    /** Dados iniciais de extensões, por id de extensão. */
    ext?: Record<string, unknown>;
  };

export type TaskPatch = Partial<EditableTaskFields> & {
  /**
   * Dados de extensões, mesclados por id de extensão:
   * `{ prioridade: { nivel: 'alta' } }` substitui só a chave `prioridade`;
   * valor `null` remove a chave.
   */
  ext?: Record<string, unknown>;
};

export type SortMode =
  | 'smart'
  | 'created_desc'
  | 'created_asc'
  | 'updated_desc'
  | 'title';

export interface NotificationSettings {
  /** Liga/desliga todas as notificações de prazo. */
  enabled: boolean;
  /** Antecedência padrão, em minutos antes do prazo. */
  defaultOffsetMinutes: number;
  /** Para tarefas sem horário: que horas do dia limite conta como "prazo". */
  allDayTime: LocalTime;
}

export interface UserSettings {
  notifications: NotificationSettings;
  sort: SortMode;
  /** Visualização da tela principal: 'list' ou '<extensão>:<view>'. */
  view: string;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: IsoTimestamp;
}

export type Unsubscribe = () => void;
