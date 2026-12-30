import { describe, expect, it } from 'vitest';
import { EventBus, type AppEvents } from '../src/core/events';
import { LocalTaskRepository } from '../src/data/local/LocalTaskRepository';
import { MemoryStore } from '../src/data/storage';
import financas, {
  lerValor,
  Livro,
  saldoAtual,
  VAZIO,
} from '../src/extensions/builtin/financas';
import { ExtensionHost } from '../src/extensions/ExtensionHost';

const user = { id: 'u1', email: 'a@b.co', displayName: 'A', createdAt: '' };

function setup() {
  const store = new MemoryStore();
  const events = new EventBus<AppEvents>();
  return new ExtensionHost([financas], { tasks: new LocalTaskRepository(store, events), events, store });
}

describe('controle financeiro', () => {
  it('lê valores digitados em centavos', () => {
    const casos: [string, number | null][] = [
      ['1234', 123400], ['1234,5', 123450], ['1.234,56', 123456], ['1.000', 100000],
      ['12.50', 1250], [' R$ 10,00 ', 1000], ['0', 0], ['0,29', 29],
      ['', null], ['abc', null], ['-5', null], ['1,234', null], ['1.23,4', null],
    ];
    for (const [texto, centavos] of casos) expect(lerValor(texto), texto).toBe(centavos);
  });

  it('começa desligada e só aparece depois de ativada', async () => {
    const host = setup();
    await host.start(user);
    expect(host.getContributions().homeCards).toHaveLength(0);
    await host.setEnabled('financas', true);
    expect(host.getContributions().homeCards).toHaveLength(1);
    expect(host.getContributions().homeCards[0].item.panel?.title).toBe('Histórico de transações');
    await host.setEnabled('financas', false);
    expect(host.getContributions().homeCards).toHaveLength(0);
  });

  it('soma e subtrai do valor inicial e mantém os dados ao desligar e religar', async () => {
    const host = setup();
    await host.start(user);
    await host.setEnabled('financas', true);
    const { storage } = host.contextFor('financas')!;
    const livro = await Livro.abrir(storage);
    await livro.definirValorInicial(10000);
    await livro.registrar({ tipo: 'entrada', centavos: 10, data: '2026-12-30', descricao: 'Troco' });
    await livro.registrar({ tipo: 'saida', centavos: 2550, data: null, descricao: null });
    const dados = livro.atual();
    expect(saldoAtual(dados)).toBe(7460);
    expect(dados.transacoes).toEqual([
      { id: 1, tipo: 'entrada', centavos: 10, data: '2026-12-30', descricao: 'Troco' },
      { id: 2, tipo: 'saida', centavos: 2550, data: null, descricao: null },
    ]);

    await host.setEnabled('financas', false);
    await host.setEnabled('financas', true);
    expect(await host.contextFor('financas')!.storage.get('dados', VAZIO)).toEqual(dados);
  });

  it('exclui só a transação escolhida e recalcula o valor atual, inclusive ao mudar o valor inicial', async () => {
    const host = setup();
    await host.start(user);
    await host.setEnabled('financas', true);
    const { storage } = host.contextFor('financas')!;
    const livro = await Livro.abrir(storage);
    await livro.definirValorInicial(10000);
    for (const centavos of [100, 200, 300])
      await livro.registrar({ tipo: 'saida', centavos, data: null, descricao: null });
    await livro.excluir(2);
    expect(livro.atual().transacoes.map((t) => t.centavos)).toEqual([100, 300]);
    expect(saldoAtual(livro.atual())).toBe(9600);

    // Mudar o valor inicial mantém as transações.
    await livro.definirValorInicial(20000);
    expect(saldoAtual(livro.atual())).toBe(19600);
    expect(await storage.get('dados', VAZIO)).toEqual(livro.atual());
  });

  it('avisa o card e o painel, e não perde alterações simultâneas', async () => {
    const host = setup();
    await host.start(user);
    await host.setEnabled('financas', true);
    const livro = await Livro.abrir(host.contextFor('financas')!.storage);
    let avisos = 0;
    const parar = livro.observar(() => avisos++);
    const t = { tipo: 'entrada', centavos: 100, data: null, descricao: null } as const;
    await Promise.all([livro.definirValorInicial(0), livro.registrar(t), livro.registrar(t), livro.excluir(1)]);
    expect(livro.atual().transacoes.map((x) => x.id)).toEqual([2]);
    expect(avisos).toBe(4);
    parar();
    await livro.registrar(t);
    expect(avisos).toBe(4);
  });
});
