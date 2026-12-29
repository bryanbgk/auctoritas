import { Copy, ListChecks, Pin, PinOff, StickyNote, Trash2, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { effectiveOffset } from '../../core/deadline';
import { newId } from '../../core/ids';
import type { ChecklistItem, NewTaskInput, Task, TaskKind, UserSettings } from '../../core/types';
import { migrateTask, TITLE_MAX, DESCRIPTION_MAX, ValidationError } from '../../data/TaskRepository';
import { useServices } from '../App';
import { ExtensionBoundary, useContributions } from '../extensions';
import { formatDateTime } from '../format';
import { ChecklistEditor } from './ChecklistEditor';
import { ColorPicker } from './ColorPicker';
import { NotificationField } from './NotificationField';
import { TagInput } from './TagInput';

interface Props {
  /** null = nova tarefa */
  task: Task | null;
  newKind?: TaskKind;
  /** Dados iniciais de uma tarefa nova (ex.: vindos de uma tela de extensão). */
  initial?: Partial<NewTaskInput>;
  userId: string;
  settings: UserSettings;
  allTags: string[];
  onClose: () => void;
  onOpenTask: (id: string) => void;
}

export function TaskEditor({ task, newKind = 'note', initial, userId, settings, allTags, onClose, onOpenTask }: Props) {
  const { tasks: repo, notifications } = useServices();
  const { editorSections, taskActions } = useContributions();
  const isNew = task == null;

  // Rascunho: nada é salvo até tocar em "Salvar".
  const [draft, setDraft] = useState<Task>(() =>
    task
      ? structuredClone(task)
      : {
          ...migrateTask({ id: 'draft', ownerId: userId }),
          kind: newKind,
          ...Object.fromEntries(Object.entries(initial ?? {}).filter(([, v]) => v !== undefined)),
          ext: structuredClone(initial?.ext ?? {}),
        },
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const set = <K extends keyof Task>(key: K, value: Task[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const tagSuggestions = useMemo(
    () => [...allTags].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [allTags],
  );

  /** Troca Nota ⇄ Lista sem perder conteúdo (linhas viram itens e vice-versa). */
  function switchKind(kind: TaskKind) {
    if (kind === draft.kind) return;
    setDraft((d) => {
      if (kind === 'checklist' && d.items.length === 0 && d.description.trim()) {
        const items: ChecklistItem[] = d.description
          .split('\n')
          .map((l) => l.replace(/^\s*[-*•]\s*/, '').trim())
          .filter(Boolean)
          .map((text) => ({ id: newId(), text, done: false }));
        return { ...d, kind, items, description: '' };
      }
      if (kind === 'note' && !d.description.trim() && d.items.length) {
        return { ...d, kind, description: d.items.map((i) => i.text).join('\n'), items: [] };
      }
      return { ...d, kind };
    });
  }

  async function maybeAskPermission(saved: Task) {
    if (!notifications.supported || !saved.dueDate) return;
    if (effectiveOffset(saved, settings.notifications) == null) return;
    if ((await notifications.permission()) === 'prompt') await notifications.requestPermission();
  }

  async function save(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = {
        kind: draft.kind,
        title: draft.title,
        description: draft.description,
        items: draft.items,
        dueDate: draft.dueDate || null,
        dueTime: draft.dueDate ? draft.dueTime || null : null,
        pinned: draft.pinned,
        color: draft.color,
        tags: draft.tags,
        notification: draft.notification,
        ext: extPatch(),
      };
      const saved = isNew ? await repo.create(userId, data) : await repo.update(task.id, data);
      onClose();
      void maybeAskPermission(saved);
    } catch (err) {
      setError(err instanceof ValidationError ? err.message : 'Não foi possível salvar.');
      if (!(err instanceof ValidationError)) console.error(err);
    } finally {
      setBusy(false);
    }
  }

  /** Só envia as chaves de extensão que mudaram no rascunho (null = removida). */
  function extPatch(): Record<string, unknown> {
    const before = task?.ext ?? {};
    const out: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(before), ...Object.keys(draft.ext)])) {
      const a = JSON.stringify(before[key]);
      const b = JSON.stringify(draft.ext[key]);
      if (a !== b) out[key] = draft.ext[key] === undefined ? null : draft.ext[key];
    }
    return out;
  }

  const setExtData = (extensionId: string, data: unknown) =>
    setDraft((d) => {
      const ext = { ...d.ext };
      if (data === undefined) delete ext[extensionId];
      else ext[extensionId] = data;
      return { ...d, ext };
    });

  const visibleActions = task
    ? taskActions.filter(({ item }) => {
        try {
          return item.when ? item.when(task) : true;
        } catch {
          return false;
        }
      })
    : [];

  async function runAction(run: (t: Task) => void | Promise<void>) {
    if (!task) return;
    try {
      await run(task);
      onClose();
    } catch (err) {
      console.error(err);
      setError('A ação da extensão falhou.');
    }
  }

  async function duplicate() {
    if (!task) return;
    const copy = await repo.duplicate(task.id);
    onOpenTask(copy.id);
  }

  async function remove() {
    if (!task) return;
    await repo.remove(task.id);
    onClose();
  }

  return (
    <form className={`editor${draft.color ? ` c-${draft.color}` : ''}`} onSubmit={save} noValidate>
      <header className="editor-head">
        <button type="button" className="icon-btn" aria-label="Fechar sem salvar" onClick={onClose}>
          <X size={22} />
        </button>
        <h2 className="editor-heading">{isNew ? 'Nova tarefa' : 'Editar'}</h2>
        <div className="editor-actions">
          <button
            type="button"
            className={`icon-btn${draft.pinned ? ' on' : ''}`}
            aria-pressed={draft.pinned}
            aria-label={draft.pinned ? 'Desafixar' : 'Fixar no topo'}
            title={draft.pinned ? 'Desafixar' : 'Fixar no topo'}
            onClick={() => set('pinned', !draft.pinned)}
          >
            {draft.pinned ? <PinOff size={20} /> : <Pin size={20} />}
          </button>
          {!isNew && (
            <>
              <button type="button" className="icon-btn" aria-label="Fazer uma cópia" title="Fazer uma cópia" onClick={duplicate}>
                <Copy size={20} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Excluir"
                title="Excluir"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={20} />
              </button>
            </>
          )}
          <button className="btn primary" disabled={busy}>
            Salvar
          </button>
        </div>
      </header>

      {confirmDelete && (
        <div className="confirm-bar" role="alertdialog" aria-label="Confirmar exclusão">
          <span>Excluir esta tarefa?</span>
          <button type="button" className="btn ghost" onClick={() => setConfirmDelete(false)}>
            Cancelar
          </button>
          <button type="button" className="btn danger-solid" onClick={remove}>
            Excluir
          </button>
        </div>
      )}

      <div className="editor-body">
        <input
          className="title-input"
          value={draft.title}
          onChange={(e) => set('title', e.target.value)}
          maxLength={TITLE_MAX}
          placeholder="Título"
          aria-label="Título"
          autoFocus={isNew}
        />

        <div className="segmented" role="radiogroup" aria-label="Tipo">
          <button
            type="button"
            role="radio"
            aria-checked={draft.kind === 'note'}
            className={draft.kind === 'note' ? 'active' : ''}
            onClick={() => switchKind('note')}
          >
            <StickyNote size={16} /> Nota
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={draft.kind === 'checklist'}
            className={draft.kind === 'checklist' ? 'active' : ''}
            onClick={() => switchKind('checklist')}
          >
            <ListChecks size={16} /> Lista
          </button>
        </div>

        {draft.kind === 'note' ? (
          <textarea
            className="desc-input"
            value={draft.description}
            onChange={(e) => set('description', e.target.value)}
            maxLength={DESCRIPTION_MAX}
            placeholder="Descrição"
            aria-label="Descrição"
            rows={5}
          />
        ) : (
          <ChecklistEditor items={draft.items} onChange={(items) => set('items', items)} />
        )}

        <section className="ed-section">
          <h3>Prazo</h3>
          <div className="due-row">
            <label className="field compact">
              <span>Data limite</span>
              <input
                type="date"
                value={draft.dueDate ?? ''}
                onChange={(e) => set('dueDate', e.target.value || null)}
              />
            </label>
            <label className="field compact">
              <span>Horário (opcional)</span>
              <input
                type="time"
                value={draft.dueTime ?? ''}
                disabled={!draft.dueDate}
                onChange={(e) => set('dueTime', e.target.value || null)}
              />
            </label>
            {(draft.dueDate || draft.dueTime) && (
              <button
                type="button"
                className="btn ghost"
                onClick={() => setDraft((d) => ({ ...d, dueDate: null, dueTime: null }))}
              >
                Limpar
              </button>
            )}
          </div>
        </section>

        <section className="ed-section">
          <h3>Notificação</h3>
          <NotificationField
            value={draft.notification}
            onChange={(n) => set('notification', n)}
            settings={settings.notifications}
            draft={draft}
          />
        </section>

        <section className="ed-section">
          <h3>Cor</h3>
          <ColorPicker value={draft.color} onChange={(c) => set('color', c)} />
        </section>

        <section className="ed-section">
          <h3>Tags</h3>
          <TagInput tags={draft.tags} suggestions={tagSuggestions} onChange={(t) => set('tags', t)} />
        </section>

        {editorSections.map(({ extensionId, item }) => (
          <section key={`${extensionId}:${item.id}`} className="ed-section">
            <h3>{item.title}</h3>
            <ExtensionBoundary extensionId={extensionId}>
              <item.component
                task={task}
                draft={draft}
                data={draft.ext[extensionId]}
                setData={(d) => setExtData(extensionId, d)}
              />
            </ExtensionBoundary>
          </section>
        ))}

        {visibleActions.length > 0 && (
          <section className="ed-section">
            <h3>Ações</h3>
            <div className="ext-actions">
              {visibleActions.map(({ extensionId, item }) => (
                <button
                  key={`${extensionId}:${item.id}`}
                  type="button"
                  className="btn"
                  onClick={() => runAction(item.run)}
                >
                  {item.emoji && <span aria-hidden="true">{item.emoji}</span>}
                  {item.label}
                </button>
              ))}
            </div>
          </section>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {task && (
          <footer className="editor-meta muted tiny">
            Criada em {formatDateTime(task.createdAt)}
            {task.updatedAt !== task.createdAt && ` · alterada em ${formatDateTime(task.updatedAt)}`}
          </footer>
        )}
      </div>
    </form>
  );
}
