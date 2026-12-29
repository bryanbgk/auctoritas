import { defineExtension, type CardBadge, type EditorSectionProps } from '../api';

/**
 * Exemplo de extensão com dados na tarefa + seção no editor + selo no card.
 * Guarda em task.ext.prioridade = { nivel: 'baixa' | 'media' | 'alta' }.
 */
type Nivel = 'baixa' | 'media' | 'alta';
interface Dados {
  nivel: Nivel;
}

const NIVEIS: { value: Nivel; label: string; tone: CardBadge['tone'] }[] = [
  { value: 'baixa', label: 'Baixa', tone: 'info' },
  { value: 'media', label: 'Média', tone: 'warning' },
  { value: 'alta', label: 'Alta', tone: 'danger' },
];

function SecaoPrioridade({ data, setData }: EditorSectionProps) {
  const atual = (data as Dados | undefined)?.nivel;
  return (
    <div className="segmented" role="radiogroup" aria-label="Prioridade">
      <button
        type="button"
        role="radio"
        aria-checked={!atual}
        className={!atual ? 'active' : ''}
        onClick={() => setData(undefined)}
      >
        Nenhuma
      </button>
      {NIVEIS.map((n) => (
        <button
          key={n.value}
          type="button"
          role="radio"
          aria-checked={atual === n.value}
          className={atual === n.value ? 'active' : ''}
          onClick={() => setData({ nivel: n.value } satisfies Dados)}
        >
          {n.label}
        </button>
      ))}
    </div>
  );
}

export default defineExtension({
  manifest: {
    id: 'prioridade',
    name: 'Prioridade',
    version: '1.0.0',
    description: 'Marque tarefas como prioridade baixa, média ou alta e veja um selo no card.',
    apiVersion: 1,
  },
  activate(ctx) {
    ctx.contribute.editorSection({
      id: 'nivel',
      title: 'Prioridade',
      order: 10,
      component: SecaoPrioridade,
    });

    ctx.contribute.cardBadge((task) => {
      const nivel = ctx.tasks.getData<Dados>(task)?.nivel;
      const def = NIVEIS.find((n) => n.value === nivel);
      if (!def || task.done) return null;
      return { label: `Prioridade ${def.label.toLowerCase()}`, tone: def.tone };
    });
  },
});
