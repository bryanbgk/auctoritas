import { defineExtension } from '../api';

/** Exemplo de ação no editor que altera campos do núcleo da tarefa. */

function somarDias(data: string, dias: number): string {
  const [y, m, d] = data.split('-').map(Number);
  const nova = new Date(y, m - 1, d + dias);
  const mm = String(nova.getMonth() + 1).padStart(2, '0');
  const dd = String(nova.getDate()).padStart(2, '0');
  return `${nova.getFullYear()}-${mm}-${dd}`;
}

export default defineExtension({
  manifest: {
    id: 'adiar',
    name: 'Adiar prazo',
    version: '1.0.0',
    description: 'Botões para empurrar a data limite em 1 dia ou 1 semana.',
    apiVersion: 1,
  },
  activate(ctx) {
    const adiar = (dias: number) => async (task: { id: string; dueDate: string | null }) => {
      if (!task.dueDate) return;
      await ctx.tasks.update(task.id, { dueDate: somarDias(task.dueDate, dias) });
    };

    ctx.contribute.taskAction({
      id: 'um-dia',
      label: 'Adiar 1 dia',
      emoji: '⏭️',
      when: (task) => !!task.dueDate && !task.done,
      run: adiar(1),
    });
    ctx.contribute.taskAction({
      id: 'uma-semana',
      label: 'Adiar 1 semana',
      emoji: '📅',
      when: (task) => !!task.dueDate && !task.done,
      run: adiar(7),
    });
  },
});

export { somarDias };
