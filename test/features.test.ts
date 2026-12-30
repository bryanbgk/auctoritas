import { describe, expect, it } from 'vitest';
import { notificationTriggerAt } from '../src/core/deadline';
import type { Task } from '../src/core/types';
import { LocalTaskRepository } from '../src/data/local/LocalTaskRepository';
import { DEFAULT_SETTINGS, LocalSettingsRepository, normalizeSettings } from '../src/data/SettingsRepository';
import { MemoryStore } from '../src/data/storage';
import { migrateTask, sortTasks, ValidationError } from '../src/data/TaskRepository';
import { notificationId } from '../src/notifications/NotificationScheduler';
import { describeDue, matchesTerms, queryTerms } from '../src/ui/format';

const N = DEFAULT_SETTINGS.notifications;

function task(over: Partial<Task>): Task {
  return { ...migrateTask({ id: Math.random().toString(36), ownerId: 'u1' }), ...over };
}

describe('migração v1 → v2', () => {
  it('preenche os campos novos sem perder os antigos', async () => {
    const store = new MemoryStore();
    await store.set(
      'tasks.v1',
      JSON.stringify([
        {
          id: 'a', ownerId: 'u1', memberIds: ['u1'], title: 'Antiga', description: 'x',
          dueDate: '2027-01-02', done: false, createdAt: '2026-12-01T10:00:00.000Z',
          updatedAt: '2026-12-01T10:00:00.000Z', deletedAt: null, ext: {}, schemaVersion: 1,
        },
      ]),
    );
    const [t] = await new LocalTaskRepository(store).list('u1');
    expect(t).toMatchObject({
      title: 'Antiga', description: 'x', dueDate: '2027-01-02', dueTime: null, kind: 'note',
      items: [], tags: [], pinned: false, color: null, notification: { mode: 'default' }, schemaVersion: 2,
    });
  });
});

describe('campos novos', () => {
  it('horário só existe com data limite', async () => {
    const repo = new LocalTaskRepository(new MemoryStore());
    const a = await repo.create('u1', { title: 'A', dueTime: '10:00' });
    expect(a.dueTime).toBeNull();
    const b = await repo.create('u1', { title: 'B', dueDate: '2027-01-02', dueTime: '10:00:00' });
    expect(b.dueTime).toBe('10:00');
    const c = await repo.update(b.id, { dueDate: null });
    expect(c.dueTime).toBeNull();
    await expect(repo.create('u1', { title: 'X', dueDate: '2027-01-02', dueTime: '25:00' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('lista com itens, cor, tags e pin', async () => {
    const repo = new LocalTaskRepository(new MemoryStore());
    const t = await repo.create('u1', {
      title: 'Mercado', kind: 'checklist',
      items: [{ id: '', text: ' pão ', done: false }, { id: 'x', text: '   ', done: false }, { id: 'y', text: 'leite', done: true }],
      color: 'green', tags: ['#Casa', 'casa', ' compras  da semana '], pinned: true,
    });
    expect(t.items.map((i) => [i.text, i.done])).toEqual([['pão', false], ['leite', true]]);
    expect(t.items[0].id).not.toBe('');
    expect(t.tags).toEqual(['Casa', 'compras da semana']);
    expect(t.color).toBe('green');
    expect(t.pinned).toBe(true);
    await expect(repo.update(t.id, { color: 'neon' as never })).rejects.toBeInstanceOf(ValidationError);
  });

  it('copia a tarefa com novo id, nova criação, sem pin e não concluída', async () => {
    const repo = new LocalTaskRepository(new MemoryStore());
    const t = await repo.create('u1', {
      title: 'Original', kind: 'checklist', items: [{ id: 'i1', text: 'a', done: true }], pinned: true, tags: ['x'],
    });
    await repo.update(t.id, { done: true });
    const c = await repo.duplicate(t.id);
    expect(c.id).not.toBe(t.id);
    expect(c.title).toBe('Original (cópia)');
    expect(c.done).toBe(false);
    expect(c.pinned).toBe(false);
    expect(c.tags).toEqual(['x']);
    expect(c.items[0]).toMatchObject({ text: 'a', done: true });
    expect(c.items[0].id).not.toBe('i1');
    expect(await repo.list('u1')).toHaveLength(2);
  });
});

describe('ordenação', () => {
  const a = task({ title: 'b-sem prazo', createdAt: '2026-12-03T00:00:00Z', updatedAt: '2026-12-03T00:00:00Z' });
  const b = task({ title: 'a-amanhã 08h', dueDate: '2027-01-02', dueTime: '08:00', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-05T00:00:00Z' });
  const c = task({ title: 'c-amanhã sem hora', dueDate: '2027-01-02', createdAt: '2026-12-02T00:00:00Z', updatedAt: '2026-12-02T00:00:00Z' });
  const d = task({ title: 'd-sem prazo antiga', createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' });
  const titles = (l: Task[]) => l.map((t) => t.title[0]);

  it('padrão: prazo (com horário antes do fim do dia), depois criação mais recente', () => {
    expect(titles(sortTasks([a, b, c, d]))).toEqual(['a', 'c', 'b', 'd']);
  });
  it('outros modos', () => {
    expect(titles(sortTasks([a, b, c, d], 'created_desc'))).toEqual(['b', 'c', 'a', 'd']);
    expect(titles(sortTasks([a, b, c, d], 'created_asc'))).toEqual(['d', 'a', 'c', 'b']);
    expect(titles(sortTasks([a, b, c, d], 'updated_desc'))).toEqual(['a', 'b', 'c', 'd']);
    expect(titles(sortTasks([a, b, c, d], 'title'))).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('notificações', () => {
  it('usa o padrão geral, o personalizado ou nenhum', () => {
    const t = task({ dueDate: '2027-01-10', dueTime: '14:00' });
    expect(notificationTriggerAt(t, N)).toEqual(new Date(2027, 0, 10, 13, 0));
    expect(notificationTriggerAt({ ...t, notification: { mode: 'custom', offsetMinutes: 1440 } }, N)).toEqual(new Date(2027, 0, 9, 14, 0));
    expect(notificationTriggerAt({ ...t, notification: { mode: 'off' } }, N)).toBeNull();
    expect(notificationTriggerAt(t, { ...N, enabled: false })).toBeNull();
    expect(notificationTriggerAt({ ...t, done: true }, N)).toBeNull();
  });
  it('sem horário usa a hora configurada do dia limite', () => {
    const t = task({ dueDate: '2027-01-10' });
    expect(notificationTriggerAt(t, { ...N, allDayTime: '09:00', defaultOffsetMinutes: 0 })).toEqual(new Date(2027, 0, 10, 9, 0));
  });
  it('id numérico estável e positivo', () => {
    const id = notificationId('3f1e2d4c-aaaa-bbbb-cccc-000000000000');
    expect(id).toBe(notificationId('3f1e2d4c-aaaa-bbbb-cccc-000000000000'));
    expect(id).toBeGreaterThan(1);
    expect(id).toBeLessThanOrEqual(0x7fffffff);
  });
});

describe('configurações', () => {
  it('normaliza valores inválidos e salva por usuário', async () => {
    expect(normalizeSettings({ sort: 'x' as never, notifications: { enabled: true, defaultOffsetMinutes: -5, allDayTime: '99:00' } })).toEqual(DEFAULT_SETTINGS);
    const repo = new LocalSettingsRepository(new MemoryStore());
    await repo.save('u1', { ...DEFAULT_SETTINGS, sort: 'title' });
    expect((await repo.get('u1')).sort).toBe('title');
    expect((await repo.get('u2')).sort).toBe('smart');
  });
});

describe('rótulo do prazo', () => {
  const now = new Date(2027, 0, 10, 12, 0);
  it('considera o horário', () => {
    expect(describeDue({ dueDate: '2027-01-10', dueTime: '14:00' }, now)).toEqual({ label: 'Hoje 14:00', state: 'today' });
    expect(describeDue({ dueDate: '2027-01-10', dueTime: '08:00' }, now)?.state).toBe('overdue');
    expect(describeDue({ dueDate: '2027-01-11', dueTime: null }, now)).toEqual({ label: 'Amanhã', state: 'soon' });
    expect(describeDue({ dueDate: null, dueTime: null }, now)).toBeNull();
  });
});

describe('pesquisa', () => {
  const both = task({ title: 'Almoço', tags: ['teste', 'comida'] });
  const onlyOne = task({ title: 'Rascunho', tags: ['teste'] });
  const search = (query: string) =>
    [both, onlyOne].filter((t) => matchesTerms(t, queryTerms(query))).map((t) => t.title);

  it('filtra por mais de uma tag, em qualquer ordem', () => {
    expect(search('teste comida')).toEqual(['Almoço']);
    expect(search('  comida   teste ')).toEqual(['Almoço']);
    expect(search('teste')).toEqual(['Almoço', 'Rascunho']);
    expect(search('teste viagem')).toEqual([]);
  });
  it('combina tag com outros campos, sem diferenciar acentos e maiúsculas', () => {
    expect(search('ALMOCO comida')).toEqual(['Almoço']);
  });
  it('aceita # antes da tag e ignora pesquisa vazia', () => {
    expect(search('#teste #comida')).toEqual(['Almoço']);
    expect(search(' # ')).toEqual(['Almoço', 'Rascunho']);
  });
});
