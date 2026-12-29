import { useState, type FormEvent } from 'react';
import type { Task } from '../../core/types';
import { DESCRIPTION_MAX, TITLE_MAX, ValidationError } from '../../data/TaskRepository';
import { useServices } from '../App';
import { formatDateTime } from '../format';

interface Props {
  /** null = nova tarefa */
  task: Task | null;
  userId: string;
  onClose: () => void;
}

export function TaskEditor({ task, userId, onClose }: Props) {
  const { tasks: repo } = useServices();
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isNew = task == null;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = { title, description, dueDate: dueDate || null };
      if (isNew) await repo.create(userId, data);
      else await repo.update(task.id, data);
      onClose();
    } catch (err) {
      setError(err instanceof ValidationError ? err.message : 'Não foi possível salvar.');
      if (!(err instanceof ValidationError)) console.error(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!task) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await repo.remove(task.id);
    onClose();
  }

  return (
    <form className="editor" onSubmit={save} noValidate>
      <header className="editor-head">
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancelar
        </button>
        <h2>{isNew ? 'Nova tarefa' : 'Editar tarefa'}</h2>
        <button className="btn primary" disabled={busy}>
          Salvar
        </button>
      </header>

      <div className="editor-body">
        <label className="field">
          <span>Título</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={TITLE_MAX}
            autoFocus={isNew}
            required
          />
        </label>

        <label className="field">
          <span>Descrição</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={DESCRIPTION_MAX}
            rows={6}
          />
        </label>

        <label className="field">
          <span>Data limite</span>
          <div className="row">
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            {dueDate && (
              <button type="button" className="btn ghost" onClick={() => setDueDate('')}>
                Limpar
              </button>
            )}
          </div>
        </label>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {task && (
          <footer className="editor-meta">
            <p className="muted tiny">Criada em {formatDateTime(task.createdAt)}</p>
            {task.updatedAt !== task.createdAt && (
              <p className="muted tiny">Alterada em {formatDateTime(task.updatedAt)}</p>
            )}
            <button type="button" className="btn danger" onClick={remove}>
              {confirmDelete ? 'Toque de novo para excluir' : 'Excluir tarefa'}
            </button>
          </footer>
        )}
      </div>
    </form>
  );
}
