import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { ArrowLeft, ArrowUpDown, ListChecks, Plus, Search, Settings, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SortMode, Task, TaskKind, User, UserSettings } from '../core/types';
import { DEFAULT_SETTINGS } from '../data/SettingsRepository';
import { SORT_LABELS, sortTasks } from '../data/TaskRepository';
import { useServices } from './App';
import { TaskCard } from './components/TaskCard';
import { TaskEditor } from './components/TaskEditor';
import { ExtensionBoundary, useContributions } from './extensions';
import { normalizeQuery, searchableText } from './format';
import { SettingsScreen } from './SettingsScreen';

type Filter = 'pending' | 'done';
type Selection =
  | { kind: 'none' }
  | { kind: 'new'; taskKind: TaskKind }
  | { kind: 'edit'; id: string }
  | { kind: 'settings' }
  | { kind: 'homeCard'; key: string };

const lower = (s: string) => s.toLocaleLowerCase('pt-BR');

export function TasksScreen({ user }: { user: User }) {
  const services = useServices();
  const { tasks: repo, settings: settingsRepo, notifications, extensions } = services;
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [filter, setFilter] = useState<Filter>('pending');
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection>({ kind: 'none' });
  const { homeCards } = useContributions();

  useEffect(() => repo.subscribe(user.id, setTasks), [repo, user.id]);
  useEffect(() => {
    extensions.start(user);
    return () => {
      extensions.stop();
    };
  }, [extensions, user]);
  useEffect(() => settingsRepo.subscribe(user.id, setSettings), [settingsRepo, user.id]);

  // Reprograma as notificações sempre que tarefas ou configurações mudam.
  useEffect(() => {
    if (tasks) notifications.sync(tasks, settings);
  }, [tasks, settings, notifications]);

  // Tocar numa notificação abre a tarefa.
  useEffect(
    () => notifications.onOpenTask((id) => setSelection({ kind: 'edit', id })),
    [notifications],
  );

  const allTags = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tasks ?? []) for (const tag of t.tags) if (!map.has(lower(tag))) map.set(lower(tag), tag);
    return [...map.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [tasks]);

  // Se a tag filtrada sumiu de todas as tarefas, limpa o filtro.
  useEffect(() => {
    if (activeTag && !allTags.some((t) => lower(t) === lower(activeTag))) setActiveTag(null);
  }, [allTags, activeTag]);

  const q = normalizeQuery(query);
  const { pinned, others, pendingCount, doneCount } = useMemo(() => {
    const list = tasks ?? [];
    const inTab = list.filter((t) => (filter === 'done' ? t.done : !t.done));
    const filtered = inTab.filter(
      (t) =>
        (!activeTag || t.tags.some((tag) => lower(tag) === lower(activeTag))) &&
        (!q || searchableText(t).includes(q)),
    );
    const sorted = sortTasks(filtered, settings.sort);
    const pendingCount = list.filter((t) => !t.done).length;
    return {
      pinned: sorted.filter((t) => t.pinned),
      others: sorted.filter((t) => !t.pinned),
      pendingCount,
      doneCount: list.length - pendingCount,
    };
  }, [tasks, filter, activeTag, q, settings.sort]);

  const selectedTask =
    selection.kind === 'edit' ? (tasks?.find((t) => t.id === selection.id) ?? null) : null;
  const openCard =
    selection.kind === 'homeCard'
      ? homeCards.find((c) => `${c.extensionId}:${c.item.id}` === selection.key)
      : undefined;
  const cardPanel = openCard?.item.panel;
  const cardCtx = openCard ? extensions.contextFor(openCard.extensionId) : null;
  const panelOpen =
    selection.kind === 'new' ||
    selection.kind === 'settings' ||
    selectedTask != null ||
    (cardPanel != null && cardCtx != null);

  // Botão "voltar" do Android fecha o painel em vez de sair do app.
  const panelOpenRef = useRef(panelOpen);
  panelOpenRef.current = panelOpen;
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (panelOpenRef.current) setSelection({ kind: 'none' });
      else if (!canGoBack) CapApp.minimizeApp();
    });
    return () => {
      handle.then((h) => h.remove());
    };
  }, []);

  const close = () => setSelection({ kind: 'none' });
  const setSort = (sort: SortMode) => settingsRepo.save(user.id, { ...settings, sort });

  const toggleItem = (task: Task, itemId: string) =>
    repo.update(task.id, {
      items: task.items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)),
    });

  const renderCards = (list: Task[]) => (
    <ul className="card-grid">
      {list.map((t) => (
        <TaskCard
          key={t.id}
          task={t}
          selected={selectedTask?.id === t.id}
          activeTag={activeTag}
          onOpen={() => setSelection({ kind: 'edit', id: t.id })}
          onToggleDone={() => repo.update(t.id, { done: !t.done })}
          onToggleItem={(itemId) => toggleItem(t, itemId)}
          onTagClick={(tag) => setActiveTag((cur) => (cur && lower(cur) === lower(tag) ? null : tag))}
        />
      ))}
    </ul>
  );

  const hasFilters = !!q || !!activeTag;
  const nothing = tasks != null && pinned.length === 0 && others.length === 0;

  return (
    <div className={`tasks-layout${panelOpen ? ' panel-open' : ''}`}>
      <section className="list-pane">
        <header className="topbar">
          <div className="search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pesquisar tarefas"
              aria-label="Pesquisar tarefas"
            />
            {query && (
              <button className="icon-btn small" aria-label="Limpar pesquisa" onClick={() => setQuery('')}>
                <X size={16} />
              </button>
            )}
          </div>
          <button
            className="icon-btn"
            aria-label="Configurações"
            onClick={() => setSelection({ kind: 'settings' })}
          >
            <Settings size={22} />
          </button>
        </header>

        {homeCards.map(({ extensionId, item }) => {
          const ctx = extensions.contextFor(extensionId);
          const key = `${extensionId}:${item.id}`;
          return ctx ? (
            <section key={key} className="settings-card home-card" aria-label={item.title}>
              <h2>{item.title}</h2>
              <ExtensionBoundary extensionId={extensionId}>
                <item.component
                  ctx={ctx}
                  panelOpen={openCard?.item === item}
                  openPanel={() => item.panel && setSelection({ kind: 'homeCard', key })}
                />
              </ExtensionBoundary>
            </section>
          ) : null;
        })}

        <div className="toolbar">
          <div className="tabs" role="tablist">
            <button
              role="tab"
              aria-selected={filter === 'pending'}
              className={filter === 'pending' ? 'active' : ''}
              onClick={() => setFilter('pending')}
            >
              Pendentes <span className="count">{pendingCount}</span>
            </button>
            <button
              role="tab"
              aria-selected={filter === 'done'}
              className={filter === 'done' ? 'active' : ''}
              onClick={() => setFilter('done')}
            >
              Concluídas <span className="count">{doneCount}</span>
            </button>
          </div>
          <label className="sort" title="Ordenar">
            <ArrowUpDown size={16} aria-hidden="true" />
            <select
              value={settings.sort}
              aria-label="Ordenar por"
              onChange={(e) => setSort(e.target.value as SortMode)}
            >
              {(Object.keys(SORT_LABELS) as SortMode[]).map((m) => (
                <option key={m} value={m}>
                  {SORT_LABELS[m]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {allTags.length > 0 && (
          <div className="tag-filter" role="toolbar" aria-label="Filtrar por tag">
            <button className={`chip tag${!activeTag ? ' active' : ''}`} onClick={() => setActiveTag(null)}>
              Todas
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                className={`chip tag${activeTag && lower(activeTag) === lower(tag) ? ' active' : ''}`}
                aria-pressed={!!activeTag && lower(activeTag) === lower(tag)}
                onClick={() => setActiveTag((cur) => (cur && lower(cur) === lower(tag) ? null : tag))}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}

        {nothing ? (
          <div className="empty">
            {hasFilters ? (
              <p className="muted">Nenhuma tarefa encontrada com esse filtro.</p>
            ) : filter === 'pending' ? (
              <>
                <p>Tudo em dia por aqui.</p>
                <p className="muted">Crie uma tarefa ou uma lista com os botões abaixo.</p>
              </>
            ) : (
              <p className="muted">Nada concluído ainda.</p>
            )}
          </div>
        ) : (
          <>
            {pinned.length > 0 && (
              <>
                <h2 className="section-label">Fixadas</h2>
                {renderCards(pinned)}
                {others.length > 0 && <h2 className="section-label">Outras</h2>}
              </>
            )}
            {renderCards(others)}
          </>
        )}

        <div className="fab-group">
          <button
            className="fab secondary"
            aria-label="Nova lista"
            title="Nova lista"
            onClick={() => setSelection({ kind: 'new', taskKind: 'checklist' })}
          >
            <ListChecks size={22} />
          </button>
          <button className="fab" onClick={() => setSelection({ kind: 'new', taskKind: 'note' })}>
            <Plus size={20} strokeWidth={3} aria-hidden="true" /> Nova tarefa
          </button>
        </div>
      </section>

      <section className="panel-pane" aria-hidden={!panelOpen ? true : undefined}>
        {selection.kind === 'settings' ? (
          <SettingsScreen user={user} settings={settings} onClose={close} />
        ) : openCard && cardPanel && cardCtx ? (
          <div className="settings">
            <header className="editor-head">
              <button className="icon-btn" aria-label="Voltar" onClick={close}>
                <ArrowLeft size={22} />
              </button>
              <h2 className="editor-heading visible">{cardPanel.title}</h2>
            </header>
            <div className="editor-body">
              <ExtensionBoundary key={selection.kind === 'homeCard' ? selection.key : ''} extensionId={openCard.extensionId}>
                <cardPanel.component ctx={cardCtx} />
              </ExtensionBoundary>
            </div>
          </div>
        ) : panelOpen ? (
          <TaskEditor
            key={selectedTask?.id ?? `new-${selection.kind === 'new' ? selection.taskKind : ''}`}
            task={selectedTask}
            newKind={selection.kind === 'new' ? selection.taskKind : 'note'}
            userId={user.id}
            settings={settings}
            allTags={allTags}
            onClose={close}
            onOpenTask={(id) => setSelection({ kind: 'edit', id })}
          />
        ) : (
          <div className="panel-placeholder muted">Selecione uma tarefa ou crie uma nova.</div>
        )}
      </section>
    </div>
  );
}
