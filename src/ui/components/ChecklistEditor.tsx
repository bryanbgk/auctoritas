import { Check, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { newId } from '../../core/ids';
import type { ChecklistItem } from '../../core/types';
import { ITEM_MAX } from '../../data/TaskRepository';

interface Props {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
}

/** Editor de lista estilo Keep: Enter cria o próximo item; marcados descem para um grupo próprio. */
export function ChecklistEditor({ items, onChange }: Props) {
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const [focusId, setFocusId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const newInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focusId) return;
    inputs.current.get(focusId)?.focus();
    setFocusId(null);
  }, [focusId, items]);

  const pending = items.filter((i) => !i.done);
  const checked = items.filter((i) => i.done);

  const update = (id: string, patch: Partial<ChecklistItem>) =>
    onChange(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const removeItem = (id: string, focusPrevious: boolean) => {
    const index = items.findIndex((i) => i.id === id);
    const next = items.filter((i) => i.id !== id);
    onChange(next);
    if (focusPrevious) {
      const prev = items.slice(0, index).reverse().find((i) => !i.done);
      if (prev) setFocusId(prev.id);
      else newInput.current?.focus();
    }
  };

  const insertAfter = (id: string) => {
    const index = items.findIndex((i) => i.id === id);
    const item: ChecklistItem = { id: newId(), text: '', done: false };
    onChange([...items.slice(0, index + 1), item, ...items.slice(index + 1)]);
    setFocusId(item.id);
  };

  const addDraft = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...items, { id: newId(), text, done: false }]);
    setDraft('');
    newInput.current?.focus();
  };

  const row = (item: ChecklistItem) => (
    <li key={item.id} className={`cl-row${item.done ? ' done' : ''}`}>
      <button
        type="button"
        className="mini-check"
        role="checkbox"
        aria-checked={item.done}
        aria-label={item.done ? 'Desmarcar item' : 'Marcar item'}
        onClick={() => update(item.id, { done: !item.done })}
      >
        {item.done && <Check size={12} strokeWidth={3} />}
      </button>
      <input
        ref={(el) => {
          if (el) inputs.current.set(item.id, el);
          else inputs.current.delete(item.id);
        }}
        value={item.text}
        maxLength={ITEM_MAX}
        aria-label="Item da lista"
        onChange={(e) => update(item.id, { text: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (!item.done) insertAfter(item.id);
          } else if (e.key === 'Backspace' && item.text === '') {
            e.preventDefault();
            removeItem(item.id, true);
          }
        }}
      />
      <button
        type="button"
        className="icon-btn small"
        aria-label="Remover item"
        onClick={() => removeItem(item.id, false)}
      >
        <X size={16} />
      </button>
    </li>
  );

  return (
    <div className="checklist">
      <ul className="cl-list">{pending.map(row)}</ul>
      <div className="cl-row cl-new">
        <Plus size={18} className="muted" aria-hidden="true" />
        <input
          ref={newInput}
          value={draft}
          maxLength={ITEM_MAX}
          placeholder="Adicionar item"
          aria-label="Novo item"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addDraft();
            }
          }}
          onBlur={addDraft}
        />
      </div>
      {checked.length > 0 && (
        <>
          <p className="cl-group muted">
            {checked.length} {checked.length === 1 ? 'item marcado' : 'itens marcados'}
          </p>
          <ul className="cl-list">{checked.map(row)}</ul>
        </>
      )}
    </div>
  );
}
