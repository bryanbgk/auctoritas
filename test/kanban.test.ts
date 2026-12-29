import { describe, expect, it } from 'vitest';
import { EventBus, type AppEvents } from '../src/core/events';
import type { User } from '../src/core/types';
import { LocalTaskRepository } from '../src/data/local/LocalTaskRepository';
import { MemoryStore } from '../src/data/storage';
import kanban from '../src/extensions/builtin/kanban';
import { normalizeBoard, readData, statusOf, storeFor, DEFAULT_BOARD } from '../src/extensions/builtin/kanban/board';
import { addInterval, describeRecurrence, nextDueDate } from '../src/extensions/builtin/kanban/recurrence';
import prioridade from '../src/extensions/builtin/prioridade';
import { ExtensionHost } from '../src/extensions/ExtensionHost';

const user: User = { id: 'u1', email: 'a@b.co', displayName: 'A', createdAt: '' };
const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 5));
};

async function setup() {
  const store = new MemoryStore();
  const events = new EventBus<AppEvents>();
  const tasks = new LocalTaskRepository(store, events);
  const host = new ExtensionHost([kanban, prioridade], { tasks, events, store });
  await host.start(user);
  const ctx = host.contextFor('kanban')!;
  return { tasks, host, ctx, board: () => storeFor(ctx).get() };
}

describe('recorrência: datas', () => {
  it('soma dias, semanas, meses e anos', () => {
    expect(addInterval('2027-01-30', 3, 'day')).toBe('2027-02-02');
    expect(addInterval('2027-01-30', 2, 'week')).toBe('2027-02-13');
    expect(addInterval('2027-01-31', 1, 'month')).toBe('2027-02-28');
    expect(addInterval('2027-02-28', 1, 'month', 31)).toBe('2027-03-31');
    expect(addInterval('2028-02-29', 1, 'year')).toBe('2029-02-28');
    expect(addInterval('2027-11-15', 3, 'month')).toBe('2028-02-15');
  });

  it('conta a partir da data limite, não da conclusão; pula datas passadas se configurado', () => {
    const mensal = { every: 1, unit: 'month' as const, skipPast: false };
    // venceu dia 10/jan, concluída dia 15/jan → próxima 10/fev
    expect(nextDueDate('2027-01-10', mensal, '2027-01-15')).toBe('2027-02-10');
    // concluída com 3 meses de atraso: sem pular = 10/fev; pulando = 10/mai
    expect(nextDueDate('2027-01-10', mensal, '2027-04-20')).toBe('2027-02-10');
    expect(nextDueDate('2027-01-10', { ...mensal, skipPast: true }, '2027-04-20')).toBe('2027-05-10');
  });

  it('descreve', () => {
    expect(describeRecurrence({ every: 1, unit: 'week' })).toBe('Toda semana');
    expect(describeRecurrence({ every: 3, unit: 'month' })).toBe('A cada 3 meses');
  });
});

describe('quadro', () => {
  it('normaliza configuração inválida', () => {
    expect(normalizeBoard(null)).toEqual(DEFAULT_BOARD);
    const b = normalizeBoard({ columns: [{ id: 'x', name: '  X ' }, { id: 'x', name: 'dup' }], initialColumnId: 'nao-existe', doneColumnId: 'x' });
    expect(b).toEqual({ columns: [{ id: 'x', name: 'X' }], initialColumnId: 'x', doneColumnId: 'x', triggerColumnId: null });
  });

  it('tarefa nova entra na coluna inicial configurada', async () => {
    const { tasks, ctx, board } = await setup();
    await storeFor(ctx).save({ ...board(), initialColumnId: 'fazendo' });
    const t = await tasks.create('u1', { title: 'A' });
    await settle();
    expect(readData((await tasks.get(t.id))!).status).toBe('fazendo');
  });

  it('mover para a coluna de concluídas conclui, e concluir move para ela', async () => {
    const { tasks, ctx, board } = await setup();
    const a = await tasks.create('u1', { title: 'A' });
    await settle();
    await ctx.tasks.setData(a.id, { status: 'concluido' });
    await settle();
    expect((await tasks.get(a.id))!.done).toBe(true);

    await ctx.tasks.setData(a.id, { status: 'fazendo' });
    await settle();
    expect((await tasks.get(a.id))!.done).toBe(false);

    await tasks.update(a.id, { done: true });
    await settle();
    expect(statusOf((await tasks.get(a.id))!, board())).toBe('concluido');

    await tasks.update(a.id, { done: false });
    await settle();
    expect(statusOf((await tasks.get(a.id))!, board())).toBe('a-fazer');
  });
});

describe('tarefas recorrentes', () => {
  it('ao concluir, cria UMA cópia completa com a próxima data limite', async () => {
    const { tasks, ctx } = await setup();
    const t = await tasks.create('u1', {
      title: 'Pagar aluguel',
      kind: 'checklist',
      items: [{ id: '', text: 'Pix', done: false }, { id: '', text: 'Comprovante', done: false }],
      dueDate: '2099-01-10',
      dueTime: '18:00',
      color: 'blue',
      tags: ['casa'],
      pinned: true,
      notification: { mode: 'custom', offsetMinutes: 1440 },
      ext: { prioridade: { nivel: 'alta' }, kanban: { recurrence: { every: 1, unit: 'month', skipPast: true } } },
    });
    await settle();
    await ctx.tasks.setData(t.id, { ...readData((await tasks.get(t.id))!), status: 'fazendo' });
    await settle();
    await tasks.update(t.id, { items: (await tasks.get(t.id))!.items.map((i) => ({ ...i, done: true })) });
    await tasks.update(t.id, { done: true });
    await settle();

    const all = await tasks.list('u1');
    expect(all).toHaveLength(2);
    const next = all.find((x) => x.id !== t.id)!;
    expect(next).toMatchObject({
      title: 'Pagar aluguel', kind: 'checklist', dueDate: '2099-02-10', dueTime: '18:00', color: 'blue',
      tags: ['casa'], pinned: true, done: false, notification: { mode: 'custom', offsetMinutes: 1440 },
    });
    expect(next.items.map((i) => [i.text, i.done])).toEqual([['Pix', false], ['Comprovante', false]]);
    expect(next.ext.prioridade).toEqual({ nivel: 'alta' });
    expect(readData(next)).toMatchObject({ status: 'a-fazer', recurrence: { every: 1, unit: 'month', anchorDay: 10 } });
    expect(readData(next).recurrence?.spawnedTaskId).toBeUndefined();

    // reabrir e concluir de novo não gera outra
    await tasks.update(t.id, { done: false });
    await settle();
    await tasks.update(t.id, { done: true });
    await settle();
    expect(await tasks.list('u1')).toHaveLength(2);
    expect(readData((await tasks.get(t.id))!).recurrence?.spawnedTaskId).toBe(next.id);
  });

  it('a cópia também é recorrente (gera a seguinte ao ser concluída)', async () => {
    const { tasks } = await setup();
    const t = await tasks.create('u1', {
      title: 'Regar plantas', dueDate: '2099-03-01',
      ext: { kanban: { recurrence: { every: 3, unit: 'day', skipPast: true } } },
    });
    await settle();
    await tasks.update(t.id, { done: true });
    await settle();
    const second = (await tasks.list('u1')).find((x) => !x.done)!;
    expect(second.dueDate).toBe('2099-03-04');
    await tasks.update(second.id, { done: true });
    await settle();
    const third = (await tasks.list('u1')).find((x) => !x.done)!;
    expect(third.dueDate).toBe('2099-03-07');
  });

  it('coluna-gatilho configurada também gera a próxima', async () => {
    const { tasks, ctx, board } = await setup();
    await storeFor(ctx).save({ ...board(), triggerColumnId: 'fazendo' });
    const t = await tasks.create('u1', {
      title: 'Relatório semanal', dueDate: '2099-05-03',
      ext: { kanban: { recurrence: { every: 1, unit: 'week', skipPast: true } } },
    });
    await settle();
    await ctx.tasks.setData(t.id, { ...readData((await tasks.get(t.id))!), status: 'fazendo' });
    await settle();
    const all = await tasks.list('u1');
    expect(all).toHaveLength(2);
    expect(all.find((x) => x.id !== t.id)!.dueDate).toBe('2099-05-10');
    expect((await tasks.get(t.id))!.done).toBe(false);
  });

  it('mover para "Concluído" no quadro gera a próxima (uma vez só)', async () => {
    const { tasks, ctx } = await setup();
    const t = await tasks.create('u1', {
      title: 'Backup', dueDate: '2099-01-01',
      ext: { kanban: { recurrence: { every: 1, unit: 'year', skipPast: true } } },
    });
    await settle();
    await ctx.tasks.setData(t.id, { ...readData((await tasks.get(t.id))!), status: 'concluido' });
    await settle();
    const all = await tasks.list('u1');
    expect(all).toHaveLength(2);
    expect(all.find((x) => x.id !== t.id)!.dueDate).toBe('2100-01-01');
  });

  it('sem recorrência, concluir não cria nada', async () => {
    const { tasks } = await setup();
    const t = await tasks.create('u1', { title: 'Única', dueDate: '2099-01-01' });
    await settle();
    await tasks.update(t.id, { done: true });
    await settle();
    expect(await tasks.list('u1')).toHaveLength(1);
  });

  it('registra a tela, a seção do editor e o painel', async () => {
    const { host } = await setup();
    const c = host.getContributions();
    expect(c.views.map((v) => v.item.title)).toEqual(['Kanban']);
    expect(c.editorSections.map((s) => s.extensionId)).toContain('kanban');
    expect(c.settingsSections.map((s) => s.extensionId)).toContain('kanban');
  });
});
