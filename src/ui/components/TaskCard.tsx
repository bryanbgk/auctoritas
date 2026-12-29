import { BellOff, CalendarClock, Check, Pin } from 'lucide-react';
import type { KeyboardEvent, MouseEvent } from 'react';
import type { Task } from '../../core/types';
import { useServices } from '../App';
import { useContributions } from '../extensions';
import { describeDue } from '../format';

interface Props {
  task: Task;
  selected: boolean;
  activeTag: string | null;
  onOpen: () => void;
  onToggleDone: () => void;
  onToggleItem: (itemId: string) => void;
  onTagClick: (tag: string) => void;
}

const PREVIEW_ITEMS = 5;

export function TaskCard({
  task,
  selected,
  activeTag,
  onOpen,
  onToggleDone,
  onToggleItem,
  onTagClick,
}: Props) {
  const { extensions } = useServices();
  useContributions(); // re-renderiza quando extensões ligam/desligam
  const badges = extensions.badgesFor(task);
  const due = describeDue(task);
  const isList = task.kind === 'checklist';
  const pendingItems = task.items.filter((i) => !i.done);
  const doneItems = task.items.length - pendingItems.length;
  const preview = pendingItems.slice(0, PREVIEW_ITEMS);
  const hiddenPending = pendingItems.length - preview.length;

  const stop = (e: MouseEvent) => e.stopPropagation();
  const onKey = (e: KeyboardEvent) => {
    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onOpen();
    }
  };

  return (
    <li
      className={[
        'card',
        task.color ? `c-${task.color}` : '',
        task.done ? 'done' : '',
        selected ? 'selected' : '',
      ].join(' ')}
    >
      <div className="card-main" role="button" tabIndex={0} onClick={onOpen} onKeyDown={onKey}>
        <div className="card-head">
          <button
            className="check"
            role="checkbox"
            aria-checked={task.done}
            aria-label={task.done ? 'Marcar como pendente' : 'Marcar como concluída'}
            onClick={(e) => {
              stop(e);
              onToggleDone();
            }}
          >
            {task.done && <Check size={16} strokeWidth={3} />}
          </button>
          <h3 className="card-title">{task.title}</h3>
          {task.pinned && <Pin className="pin-mark" size={16} aria-label="Fixada" />}
        </div>

        {!isList && task.description && <p className="card-desc">{task.description}</p>}

        {isList && task.items.length > 0 && (
          <ul className="card-items">
            {preview.map((item) => (
              <li key={item.id}>
                <button
                  className="mini-check"
                  role="checkbox"
                  aria-checked={false}
                  aria-label={`Marcar "${item.text}"`}
                  onClick={(e) => {
                    stop(e);
                    onToggleItem(item.id);
                  }}
                />
                <span>{item.text}</span>
              </li>
            ))}
            {(hiddenPending > 0 || doneItems > 0) && (
              <li className="card-items-more">
                {hiddenPending > 0 && `+${hiddenPending} ${hiddenPending === 1 ? 'item' : 'itens'}`}
                {hiddenPending > 0 && doneItems > 0 && ' · '}
                {doneItems > 0 && `${doneItems} ${doneItems === 1 ? 'marcado' : 'marcados'}`}
              </li>
            )}
          </ul>
        )}

        {(due || badges.length > 0 || task.tags.length > 0 || (isList && task.items.length > 0)) && (
          <div className="card-foot">
            {due && !task.done && (
              <span className={`chip due ${due.state}`}>
                <CalendarClock size={14} aria-hidden="true" />
                {due.label}
                {task.notification.mode === 'off' && (
                  <BellOff size={13} aria-label="Sem notificação" />
                )}
              </span>
            )}
            {isList && task.items.length > 0 && (
              <span className="chip progress" aria-label={`${doneItems} de ${task.items.length} itens marcados`}>
                <span className="bar">
                  <span style={{ width: `${(doneItems / task.items.length) * 100}%` }} />
                </span>
                {doneItems}/{task.items.length}
              </span>
            )}
            {badges.map((b) => (
              <span key={b.key} className={`chip ext-badge ${b.tone ?? 'neutral'}`}>
                {b.emoji && <span aria-hidden="true">{b.emoji}</span>}
                {b.label}
              </span>
            ))}
            {task.tags.map((tag) => (
              <button
                key={tag}
                className={`chip tag${activeTag?.toLowerCase() === tag.toLowerCase() ? ' active' : ''}`}
                onClick={(e) => {
                  stop(e);
                  onTagClick(tag);
                }}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}
