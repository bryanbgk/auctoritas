import { X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { normalizeTag, TAG_MAX, TAGS_MAX } from '../../data/TaskRepository';

interface Props {
  tags: string[];
  suggestions: string[];
  onChange: (tags: string[]) => void;
}

const same = (a: string, b: string) => a.toLocaleLowerCase('pt-BR') === b.toLocaleLowerCase('pt-BR');

export function TagInput({ tags, suggestions, onChange }: Props) {
  const [text, setText] = useState('');

  const add = (raw: string) => {
    const tag = normalizeTag(raw);
    setText('');
    if (!tag || tags.length >= TAGS_MAX || tags.some((t) => same(t, tag))) return;
    onChange([...tags, tag]);
  };

  const filtered = useMemo(() => {
    const q = normalizeTag(text).toLocaleLowerCase('pt-BR');
    return suggestions
      .filter((s) => !tags.some((t) => same(t, s)))
      .filter((s) => !q || s.toLocaleLowerCase('pt-BR').includes(q))
      .slice(0, 8);
  }, [suggestions, tags, text]);

  return (
    <div className="tag-input">
      <div className="tag-box">
        {tags.map((tag) => (
          <span key={tag} className="chip tag active">
            #{tag}
            <button
              type="button"
              aria-label={`Remover tag ${tag}`}
              onClick={() => onChange(tags.filter((t) => t !== tag))}
            >
              <X size={12} />
            </button>
          </span>
        ))}
        <input
          value={text}
          maxLength={TAG_MAX + 1}
          placeholder={tags.length ? 'Outra tag' : 'Adicionar tag'}
          aria-label="Nova tag"
          enterKeyHint="done"
          onChange={(e) => {
            const v = e.target.value;
            if (v.endsWith(',')) add(v.slice(0, -1));
            else setText(v);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(text);
            } else if (e.key === 'Backspace' && !text && tags.length) {
              onChange(tags.slice(0, -1));
            }
          }}
          onBlur={() => text && add(text)}
        />
      </div>
      {filtered.length > 0 && (
        <div className="tag-suggestions" aria-label="Tags existentes">
          {filtered.map((s) => (
            <button key={s} type="button" className="chip tag" onClick={() => add(s)}>
              #{s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
