import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Task, User } from '../core/types';
import { useServices } from './App';
import { TaskEditor } from './components/TaskEditor';
import { TaskItem } from './components/TaskItem';

type Filter = 'pending' | 'done';
type Selection = { kind: 'none' } | { kind: 'new' } | { kind: 'edit'; id: string };

export function TasksScreen({ user }: { user: User }) {
  const { auth, tasks: repo } = useServices();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [filter, setFilter] = useState<Filter>('pending');
  const [selection, setSelection] = useState<Selection>({ kind: 'none' });

  useEffect(() => repo.subscribe(user.id, setTasks), [repo, user.id]);

  const visible = useMemo(
    () => (tasks ?? []).filter((t) => (filter === 'done' ? t.done : !t.done)),
    [tasks, filter],
  );
  const pendingCount = tasks?.filter((t) => !t.done).length ?? 0;
  const doneCount = (tasks?.length ?? 0) - pendingCount;

  const selectedTask =
    selection.kind === 'edit' ? tasks?.find((t) => t.id === selection.id) ?? null : null;
  const editorOpen = selection.kind === 'new' || selectedTask != null;

  // Botão "voltar" do Android fecha o editor em vez de sair do app.
  const editorOpenRef = useRef(editorOpen);
  editorOpenRef.current = editorOpen;
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (editorOpenRef.current) setSelection({ kind: 'none' });
      else if (!canGoBack) CapApp.minimizeApp();
    });
    return () => {
      handle.then((h) => h.remove());
    };
  }, []);

  const close = () => setSelection({ kind: 'none' });

  return (
    <div className={`tasks-layout${editorOpen ? ' editor-open' : ''}`}>
      <section className="list-pane">
        <header className="topbar">
          <div>
            <h1 className="brand small">Auctoritas</h1>
            <p className="muted tiny">Olá, {user.displayName}</p>
          </div>
          <button className="btn ghost" onClick={() => auth.signOut()}>
            Sair
          </button>
        </header>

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

        {tasks == null ? null : visible.length === 0 ? (
          <div className="empty">
            {filter === 'pending' ? (
              <>
                <p>Nenhuma tarefa pendente.</p>
                <p className="muted">Toque em “Nova tarefa” para começar.</p>
              </>
            ) : (
              <p className="muted">Nada concluído ainda.</p>
            )}
          </div>
        ) : (
          <ul className="task-list">
            {visible.map((t) => (
              <TaskItem
                key={t.id}
                task={t}
                selected={selectedTask?.id === t.id}
                onOpen={() => setSelection({ kind: 'edit', id: t.id })}
                onToggle={() => repo.update(t.id, { done: !t.done })}
              />
            ))}
          </ul>
        )}

        <button className="fab" onClick={() => setSelection({ kind: 'new' })}>
          <span aria-hidden="true">＋</span> Nova tarefa
        </button>
      </section>

      <section className="editor-pane" aria-hidden={!editorOpen ? true : undefined}>
        {editorOpen ? (
          <TaskEditor
            key={selectedTask?.id ?? 'new'}
            task={selectedTask}
            userId={user.id}
            onClose={close}
          />
        ) : (
          <div className="editor-placeholder muted">Selecione uma tarefa ou crie uma nova.</div>
        )}
      </section>
    </div>
  );
}
