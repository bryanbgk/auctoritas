import { useEffect, useState } from 'react';
import { defineExtension, type SettingsSectionProps } from '../api';

/**
 * Exemplo de extensão que escuta eventos, guarda dados próprios (storage)
 * e mostra uma seção nas configurações.
 */
interface Contagem {
  concluidas: number;
  criadas: number;
}
const ZERO: Contagem = { concluidas: 0, criadas: 0 };

function Painel({ ctx }: SettingsSectionProps) {
  const [c, setC] = useState<Contagem>(ZERO);
  const [pendentes, setPendentes] = useState<number | null>(null);

  useEffect(() => {
    ctx.storage.get('contagem', ZERO).then(setC);
    ctx.tasks.list().then((ts) => setPendentes(ts.filter((t) => !t.done).length));
  }, [ctx]);

  return (
    <div className="ext-stats">
      <div>
        <strong>{c.criadas}</strong>
        <span className="muted tiny">criadas</span>
      </div>
      <div>
        <strong>{c.concluidas}</strong>
        <span className="muted tiny">concluídas</span>
      </div>
      <div>
        <strong>{pendentes ?? '–'}</strong>
        <span className="muted tiny">pendentes agora</span>
      </div>
    </div>
  );
}

export default defineExtension({
  manifest: {
    id: 'estatisticas',
    name: 'Estatísticas',
    version: '1.0.0',
    description: 'Conta tarefas criadas e concluídas desde que foi ligada.',
    apiVersion: 1,
  },
  activate(ctx) {
    // Serializa as gravações para não perder contagens em sequência rápida.
    let fila = Promise.resolve();
    const somar = (campo: keyof Contagem) => {
      fila = fila.then(async () => {
        const atual = await ctx.storage.get('contagem', ZERO);
        await ctx.storage.set('contagem', { ...atual, [campo]: atual[campo] + 1 });
      });
    };

    ctx.events.on('task.created', ({ task }) => {
      if (task.ownerId === ctx.user.id) somar('criadas');
    });
    ctx.events.on('task.updated', ({ task, previous }) => {
      if (task.done && !previous.done) somar('concluidas');
    });

    ctx.contribute.settingsSection({ id: 'painel', title: 'Estatísticas', component: Painel });
  },
});
