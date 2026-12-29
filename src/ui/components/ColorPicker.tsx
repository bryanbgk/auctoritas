import { Ban, Check } from 'lucide-react';
import { TASK_COLORS, type TaskColor } from '../../core/types';
import { COLOR_LABELS } from '../format';

interface Props {
  value: TaskColor | null;
  onChange: (color: TaskColor | null) => void;
}

export function ColorPicker({ value, onChange }: Props) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Cor da tarefa">
      <button
        type="button"
        role="radio"
        aria-checked={value == null}
        aria-label="Sem cor"
        className={`swatch none${value == null ? ' selected' : ''}`}
        onClick={() => onChange(null)}
      >
        <Ban size={16} />
      </button>
      {TASK_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={COLOR_LABELS[c]}
          title={COLOR_LABELS[c]}
          className={`swatch c-${c}${value === c ? ' selected' : ''}`}
          onClick={() => onChange(c)}
        >
          {value === c && <Check size={16} strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}
