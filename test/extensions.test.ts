import { describe, expect, it } from 'vitest';
import { EventBus, type AppEvents } from '../src/core/events';
import type { User } from '../src/core/types';
import { LocalTaskRepository } from '../src/data/local/LocalTaskRepository';
import { MemoryStore } from '../src/data/storage';
import { ValidationError } from '../src/data/TaskRepository';
import { defineExtension, type Extension } from '../src/extensions/api';
import adiar, { somarDias } from '../src/extensions/builtin/adiar';
import estatisticas from '../src/extensions/builtin/estatisticas';
import prioridade from '../src/extensions/builtin/prioridade';
import { ExtensionHost } from '../src/extensions/ExtensionHost';

const user: User = { id: 'u1', email: 'a@b.co', displayName: 'A', createdAt: '' };

function setup(exts: Extension[]) {
  const store = new MemoryStore();
  const events = new EventBus<AppEvents>();
  const tasks = new LocalTaskRepository(store, events);
  const host = new ExtensionHost(exts, { tasks, events, store });
  return { store, events, tasks, host };
}

const tick = () => new Promise((r) => setTimeout(r, 10));

describe('ExtensionHost', () => {
  it('ativa, registra contribuições e desfaz tudo ao desligar', async () => {
    const { host } = setup([prioridade, adiar, estatisticas]);
    await host.start(user);
    let c = host.getContributions();
    expect(c.editorSections.map((s) => s.extensionId)).toEqual(['prioridade']);
    expect(c.taskActions).toHaveLength(2);
    expect(c.settingsSections).toHaveLength(1);

    await host.setEnabled('adiar', false);
    c = host.getContributions();
    expect(c.taskActions).toHaveLength(0);
    expect(host.getInfo().find((i) => i.extension.manifest.id === 'adiar')?.enabled).toBe(false);

    await host.stop();
    expect(host.getContributions().editorSections).toHaveLength(0);
  });

  it('lembra quais extensões o usuário desligou', async () => {
    const { host, store, tasks, events } = setup([prioridade]);
    await host.start(user);
    await host.setEnabled('prioridade', false);
    await host.stop();
    const again = new ExtensionHost([prioridade], { tasks, events, store });
    await again.start(user);
    expect(again.getContributions().editorSections).toHaveLength(0);
  });

  it('dados da extensão ficam em task.ext[id] e aparecem no selo', async () => {
    const { host, tasks } = setup([prioridade]);
    await host.start(user);
    const t = await tasks.create('u1', { title: 'X' });
    const ctx = host.contextFor('prioridade')!;
    const updated = await ctx.tasks.setData(t.id, { nivel: 'alta' });
    expect(updated.ext).toEqual({ prioridade: { nivel: 'alta' } });
    expect(host.badgesFor(updated).map((b) => b.label)).toEqual(['Prioridade alta']);
    const cleared = await ctx.tasks.setData(t.id, undefined);
    expect(cleared.ext).toEqual({});
  });

  it('isola erros: activate que falha não derruba as outras', async () => {
    const quebrada = defineExtension({
      manifest: { id: 'quebrada', name: 'Q', version: '1', description: '', apiVersion: 1 },
      activate(ctx) {
        ctx.contribute.cardBadge(() => {
          throw new Error('x');
        });
        throw new Error('falhou');
      },
    });
    const seloComErro = defineExtension({
      manifest: { id: 'selo', name: 'S', version: '1', description: '', apiVersion: 1 },
      activate(ctx) {
        ctx.contribute.cardBadge(() => {
          throw new Error('y');
        });
        ctx.contribute.cardBadge(() => ({ label: 'ok' }));
      },
    });
    const { host, tasks } = setup([quebrada, seloComErro]);
    await host.start(user);
    const info = host.getInfo();
    expect(info[0].error).toBe('falhou');
    expect(info[0].active).toBe(false);
    const t = await tasks.create('u1', { title: 'X' });
    expect(host.badgesFor(t).map((b) => b.label)).toEqual(['ok']);
  });

  it('estatísticas contam eventos e guardam no storage da extensão', async () => {
    const { host, tasks } = setup([estatisticas]);
    await host.start(user);
    const t = await tasks.create('u1', { title: 'A' });
    await tasks.update(t.id, { done: true });
    await tick();
    const ctx = host.contextFor('estatisticas')!;
    expect(await ctx.storage.get('contagem', null)).toEqual({ criadas: 1, concluidas: 1 });
    await host.setEnabled('estatisticas', false);
    await tasks.create('u1', { title: 'B' });
    await tick();
    await host.setEnabled('estatisticas', true);
    expect(await host.contextFor('estatisticas')!.storage.get('contagem', null)).toEqual({ criadas: 1, concluidas: 1 });
  });

  it('ação de adiar move a data limite', async () => {
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
    const { host, tasks } = setup([adiar]);
    await host.start(user);
    const t = await tasks.create('u1', { title: 'A', dueDate: '2027-02-27' });
    const acao = host.getContributions().taskActions.find((a) => a.item.id === 'uma-semana')!;
    expect(acao.item.when!(t)).toBe(true);
    await acao.item.run(t);
    expect((await tasks.get(t.id))!.dueDate).toBe('2027-03-06');
  });

  it('não acessa tarefas de outro usuário e valida dados', async () => {
    const { host, tasks } = setup([prioridade]);
    await host.start(user);
    const alheia = await tasks.create('u2', { title: 'de outro' });
    const ctx = host.contextFor('prioridade')!;
    expect(await ctx.tasks.get(alheia.id)).toBeNull();
    await expect(ctx.tasks.setData(alheia.id, { nivel: 'alta' })).rejects.toThrow();
    const minha = await tasks.create('u1', { title: 'minha' });
    await expect(ctx.tasks.setData(minha.id, 'x'.repeat(30_000))).rejects.toBeInstanceOf(ValidationError);
  });

  it('cards da tela principal: ordena, mantém o painel e remove ao desligar', async () => {
    const comCard = (id: string, order?: number) =>
      defineExtension({
        manifest: { id, name: id, version: '1.0.0', description: '', apiVersion: 1 },
        activate(ctx) {
          ctx.contribute.homeCard({
            id: 'card',
            title: id,
            order,
            component: () => null,
            panel: { title: `Detalhes de ${id}`, component: () => null },
          });
        },
      });
    const { host } = setup([comCard('depois'), comCard('antes', 10)]);
    await host.start(user);
    expect(host.getContributions().homeCards.map((c) => c.item.panel?.title)).toEqual([
      'Detalhes de antes',
      'Detalhes de depois',
    ]);
    await host.setEnabled('antes', false);
    expect(host.getContributions().homeCards.map((c) => c.extensionId)).toEqual(['depois']);
  });

  it('recusa extensão de apiVersion diferente', async () => {
    const futura = { ...prioridade, manifest: { ...prioridade.manifest, id: 'futura', apiVersion: 2 } } as unknown as Extension;
    const { host } = setup([futura]);
    await host.start(user);
    expect(host.getInfo()[0].error).toMatch(/apiVersion/);
  });
});
