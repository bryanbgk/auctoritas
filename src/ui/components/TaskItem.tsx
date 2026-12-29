import type { Task } from '../../core/types';
import { describeDue } from '../format';

interface Props {
  task: Task;
  selected: boolean;
  onOpen: () => void;
  onToggle: () => void;
}

export function TaskItem({ task, selected, onOpen, onToggle }: Props) {
  const due = task.dueDate ? describeDue(task.dueDate) : null;
  return (
    <li className={`task${task.done ? ' done' : ''}${selected ? ' selected' : ''}`}>
      <button
        className="check"
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.done ? 'Marcar como pendente' : 'Marcar como concluída'}
        onClick={onToggle}
      >
        {task.done ? '✓' : ''}
      </button>
      <button className="task-body" onClick={onOpen}>
        <span className="task-title">{task.title}</span>
        {task.description && <span className="task-desc">{task.description}</span>}
        {due && !task.done && <span className={`due ${due.state}`}>{due.label}</span>}
      </button>
    </li>
  );
}
