/**
 * API PÚBLICA DE EXTENSÕES DO AUCTORITAS — apiVersion 1
 *
 * Extensões só devem importar deste arquivo (e de React, se tiverem UI).
 * Tudo aqui é contrato estável: mudanças incompatíveis exigem apiVersion 2.
 * Documentação completa: docs/EXTENSOES.md
 */
import type { ComponentType } from 'react';
import type { AppEvents } from '../core/events';
import type { NewTaskInput, Task, TaskPatch, Unsubscribe, User } from '../core/types';

export type { AppEvents, NewTaskInput, Task, TaskPatch, Unsubscribe, User };
export type {
  ChecklistItem,
  TaskColor,
  TaskKind,
  TaskNotification,
} from '../core/types';

export const EXTENSION_API_VERSION = 1;

export interface ExtensionManifest {
  /** Único e estável. Minúsculas, números, '.' e '-'. Ex.: 'prioridade'. É a chave em task.ext. */
  id: string;
  /** Nome exibido nas configurações. */
  name: string;
  /** Versão da extensão (semver). */
  version: string;
  /** Uma frase sobre o que faz (aparece nas configurações). */
  description: string;
  author?: string;
  /** Versão da API para a qual foi escrita. Hoje: 1. */
  apiVersion: 1;
  /** Ligada por padrão para novos usuários? (padrão: true) */
  enabledByDefault?: boolean;
}

export interface Extension {
  manifest: ExtensionManifest;
  /**
   * Chamado quando a extensão liga (login do usuário ou ativação nas
   * configurações). Registre aqui eventos e contribuições; tudo que for
   * registrado pelo `ctx` é desfeito automaticamente ao desligar.
   */
  activate(ctx: ExtensionContext): void | Promise<void>;
  /** Opcional: limpeza extra ao desligar (timers próprios etc.). */
  deactivate?(): void | Promise<void>;
}

// ---------------------------------------------------------------- contexto

export interface ExtensionContext {
  readonly manifest: ExtensionManifest;
  /** Usuário logado. */
  readonly user: User;
  readonly events: ExtensionEvents;
  readonly tasks: ExtensionTasks;
  /** Chave/valor privado da extensão, por usuário. Valores precisam ser JSON. */
  readonly storage: ExtensionStorage;
  readonly contribute: ExtensionContributions;
  /** console.log com o prefixo da extensão. */
  log(...args: unknown[]): void;
}

export interface ExtensionEvents {
  /**
   * Eventos do app:
   * - 'task.created'  { task }
   * - 'task.updated'  { task, previous }
   * - 'task.deleted'  { task }
   * - 'auth.changed'  { user | null }
   */
  on<K extends keyof AppEvents>(event: K, handler: (payload: AppEvents[K]) => void): Unsubscribe;
}

export interface ExtensionTasks {
  /** Tarefas do usuário (sem excluídas), na ordem padrão. */
  list(): Promise<Task[]>;
  get(id: string): Promise<Task | null>;
  create(input: NewTaskInput): Promise<Task>;
  /** Altera campos do núcleo. Para dados próprios use setData. */
  update(id: string, patch: TaskPatch): Promise<Task>;
  /** Lê os dados desta extensão na tarefa (task.ext[manifest.id]). */
  getData<T>(task: Task): T | undefined;
  /** Grava os dados desta extensão na tarefa. `undefined` apaga. Máx. 20 KB (JSON). */
  setData<T>(taskId: string, data: T | undefined): Promise<Task>;
}

export interface ExtensionStorage {
  get<T>(key: string, fallback: T): Promise<T>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
}

// ----------------------------------------------------------- contribuições

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface CardBadge {
  /** Texto curto (até ~20 caracteres). */
  label: string;
  tone?: BadgeTone;
  /** Emoji opcional antes do texto. */
  emoji?: string;
}

export interface EditorSectionProps {
  /** Tarefa salva, ou null se for uma tarefa nova ainda não salva. */
  task: Task | null;
  /**
   * Rascunho atual do editor (com as alterações ainda não salvas: título,
   * data limite etc.). Somente leitura; para alterar use setData.
   */
  draft: Task;
  /** Dados atuais desta extensão no RASCUNHO do editor. */
  data: unknown;
  /**
   * Altera os dados no rascunho. Só são gravados quando o usuário toca em
   * "Salvar" (e descartados se fechar sem salvar). `undefined` apaga.
   */
  setData(data: unknown): void;
}

export interface EditorSection {
  /** Único dentro da extensão. */
  id: string;
  /** Título da seção (aparece em maiúsculas, como "PRAZO"). */
  title: string;
  /** Posição relativa entre seções de extensões (menor primeiro). Padrão 100. */
  order?: number;
  component: ComponentType<EditorSectionProps>;
}

export interface SettingsSectionProps {
  ctx: ExtensionContext;
}

export interface SettingsSection {
  id: string;
  title: string;
  order?: number;
  component: ComponentType<SettingsSectionProps>;
}

export interface HomeCardProps {
  ctx: ExtensionContext;
  /** Abre o `panel` do card. Sem efeito se o card não tiver um. */
  openPanel(): void;
  /** O `panel` deste card está aberto agora? */
  panelOpen: boolean;
}

export interface HomeCardPanel {
  title: string;
  component: ComponentType<{ ctx: ExtensionContext }>;
}

export interface HomeCard {
  /** Único dentro da extensão. */
  id: string;
  /** Título no topo do card. */
  title: string;
  /** Posição relativa entre cards de extensões (menor primeiro). Padrão 100. */
  order?: number;
  component: ComponentType<HomeCardProps>;
  /**
   * Detalhes do card, abertos com `openPanel()` no mesmo lugar do editor de
   * tarefas: ao lado da lista em telas largas, em tela cheia nas estreitas.
   */
  panel?: HomeCardPanel;
}

export interface TaskAction {
  id: string;
  /** Texto do botão. */
  label: string;
  emoji?: string;
  /** Mostrar o botão para esta tarefa? Padrão: sempre. */
  when?(task: Task): boolean;
  /** Executado com a tarefa SALVA (o rascunho do editor é descartado). */
  run(task: Task): void | Promise<void>;
}

export interface ViewProps {
  ctx: ExtensionContext;
  /**
   * Tarefas do usuário já filtradas pela pesquisa e pela tag ativa, na
   * ordenação escolhida, incluindo as concluídas.
   */
  tasks: Task[];
  /** Abre o editor da tarefa. */
  openTask(id: string): void;
  /** Abre o editor de uma tarefa nova (com dados iniciais opcionais, inclusive ext). */
  createTask(initial?: Partial<NewTaskInput>): void;
}

export interface ViewContribution {
  /** Único dentro da extensão. */
  id: string;
  /** Nome no seletor de visualização (ex.: "Kanban"). Curto. */
  title: string;
  emoji?: string;
  component: ComponentType<ViewProps>;
}

export interface ExtensionContributions {
  /** Selos no rodapé do card. Chamada a cada renderização: mantenha leve e síncrona. */
  cardBadge(fn: (task: Task) => CardBadge | CardBadge[] | null | undefined): Unsubscribe;
  /** Seção extra no editor de tarefa (depois de "Tags"). */
  editorSection(section: EditorSection): Unsubscribe;
  /** Seção própria dentro de Configurações → Extensões. */
  settingsSection(section: SettingsSection): Unsubscribe;
  /** Card na tela principal, acima da lista de tarefas. */
  homeCard(card: HomeCard): Unsubscribe;
  /** Botão de ação no editor de tarefas já salvas (área "Ações"). */
  taskAction(action: TaskAction): Unsubscribe;
  /**
   * Tela alternativa à lista principal (ex.: quadro Kanban, calendário).
   * Aparece no seletor "Lista | …" no topo; a escolha fica salva.
   */
  view(view: ViewContribution): Unsubscribe;
}

/** Ajuda de tipagem para declarar uma extensão. */
export function defineExtension(ext: Extension): Extension {
  return ext;
}
