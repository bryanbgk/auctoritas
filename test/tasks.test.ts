import { describe, expect, it } from 'vitest';
import { EventBus, type AppEvents } from '../src/core/events';
import { LocalTaskRepository } from '../src/data/local/LocalTaskRepository';
import { MemoryStore } from '../src/data/storage';
import { ValidationError } from '../src/data/TaskRepository';

function setup() {
  const store = new MemoryStore();
  const events = new EventBus<AppEvents>();
  return { store, events, repo: new LocalTaskRepository(store, events) };
}

describe('LocalTaskRepository', () => {
  it('cria tarefa com data de criação e campos de sincronização', async () => {
    const { repo } = setup();
    const t = await repo.create('u1', {
      title: '  Comprar pão ',
      description: 'integral',
      dueDate: '2027-01-05',
    });
    expect(t.title).toBe('Comprar pão');
    expect(t.dueDate).toBe('2027-01-05');
    expect(t.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(t.updatedAt).toBe(t.createdAt);
    expect(t.memberIds).toEqual(['u1']);
    expect(t.deletedAt).toBeNull();
    expect(t.done).toBe(false);
  });

  it('valida título e data', async () => {
    const { repo } = setup();
    await expect(repo.create('u1', { title: '   ' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(
      repo.create('u1', { title: 'x', dueDate: '05/01/2027' }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('persiste entre instâncias e separa por usuário', async () => {
    const { store, repo } = setup();
    await repo.create('u1', { title: 'A' });
    await repo.create('u2', { title: 'B' });
    const again = new LocalTaskRepository(store);
    expect((await again.list('u1')).map((t) => t.title)).toEqual(['A']);
    expect((await again.list('u2')).map((t) => t.title)).toEqual(['B']);
  });

  it('atualiza, conclui e exclui logicamente', async () => {
    const { store, repo, events } = setup();
    const seen: string[] = [];
    events.on('task.updated', () => seen.push('updated'));
    events.on('task.deleted', () => seen.push('deleted'));

    const t = await repo.create('u1', { title: 'A' });
    await new Promise((r) => setTimeout(r, 2));
    const u = await repo.update(t.id, { done: true, title: 'A2' });
    expect(u.done).toBe(true);
    expect(u.title).toBe('A2');
    expect(u.createdAt).toBe(t.createdAt);
    expect(u.updatedAt > t.updatedAt).toBe(true);

    await repo.remove(t.id);
    expect(await repo.list('u1')).toEqual([]);
    expect(await repo.get(t.id)).toBeNull();
    // O registro continua salvo com deletedAt, para a sincronização.
    const raw = JSON.parse((await store.get('tasks.v1'))!);
    expect(raw[0].deletedAt).not.toBeNull();
    expect(seen).toEqual(['updated', 'deleted']);
  });

  it('ordena pendentes por data limite e concluídas no fim', async () => {
    const { repo } = setup();
    const a = await repo.create('u1', { title: 'sem data' });
    await repo.create('u1', { title: 'depois', dueDate: '2027-02-01' });
    await repo.create('u1', { title: 'antes', dueDate: '2027-01-01' });
    await repo.update(a.id, { done: true });
    expect((await repo.list('u1')).map((t) => t.title)).toEqual([
      'antes',
      'depois',
      'sem data',
    ]);
  });

  it('não perde escritas em sequência rápida', async () => {
    const { store, repo } = setup();
    await Promise.all(
      Array.from({ length: 20 }, (_, i) => repo.create('u1', { title: `T${i}` })),
    );
    const again = new LocalTaskRepository(store);
    expect(await again.list('u1')).toHaveLength(20);
  });

  it('avisa assinantes', async () => {
    const { repo } = setup();
    const counts: number[] = [];
    const off = repo.subscribe('u1', (tasks) => counts.push(tasks.length));
    await new Promise((r) => setTimeout(r, 0));
    await repo.create('u1', { title: 'A' });
    off();
    await repo.create('u1', { title: 'B' });
    expect(counts).toEqual([0, 1]);
  });
});
