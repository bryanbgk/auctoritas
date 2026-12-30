import { History, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { defineExtension, type ExtensionStorage, type HomeCardProps } from '../api';

/**
 * Controle financeiro: um valor inicial e transações que somam ou subtraem.
 * Guarda tudo no storage da extensão, na chave 'dados'. Valores em centavos
 * inteiros, para não acumular erro de arredondamento.
 */
export type TipoTransacao = 'entrada' | 'saida';

export interface Transacao {
  id: number;
  tipo: TipoTransacao;
  /** Sempre positivo, em centavos; o sinal vem de `tipo`. */
  centavos: number;
  /** 'YYYY-MM-DD' ou null, se não foi informada. */
  data: string | null;
  descricao: string | null;
}

export interface DadosFinancas {
  v: 1;
  /** Em centavos; null enquanto o usuário não definir. */
  valorInicial: number | null;
  /** Na ordem em que foram registradas. */
  transacoes: Transacao[];
}

export const VAZIO: DadosFinancas = { v: 1, valorInicial: null, transacoes: [] };
const CHAVE = 'dados';
const DESCRICAO_MAX = 200;

/**
 * Lê um valor digitado e devolve centavos, ou null se for inválido.
 * Aceita '1234', '1234,5', '1.234,56', 'R$ 10,00' e também '12.50', porque
 * alguns teclados numéricos só oferecem o ponto.
 */
export function lerValor(texto: string): number | null {
  let s = texto.replace(/^\s*R\$/i, '').trim();
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '');
  const m = /^(\d{1,10})(?:[.,](\d{1,2}))?$/.exec(s);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null;
}

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const formatar = (centavos: number) => moeda.format(centavos / 100);
const nomeDa = (t: Transacao) => t.descricao ?? (t.tipo === 'entrada' ? 'Entrada' : 'Saída');
const formatarData = (data: string) => data.split('-').reverse().join('/');

export function saldoAtual({ valorInicial, transacoes }: DadosFinancas): number {
  return transacoes.reduce(
    (total, t) => total + (t.tipo === 'entrada' ? t.centavos : -t.centavos),
    valorInicial ?? 0,
  );
}

/**
 * Estado compartilhado entre o card e o painel do histórico, que podem estar
 * visíveis ao mesmo tempo. As gravações entram numa fila, para uma não
 * sobrescrever a outra.
 */
export class Livro {
  private ouvintes = new Set<() => void>();
  private fila: Promise<void> = Promise.resolve();

  private constructor(
    private storage: ExtensionStorage,
    private dados: DadosFinancas,
  ) {}

  static async abrir(storage: ExtensionStorage): Promise<Livro> {
    return new Livro(storage, await storage.get(CHAVE, VAZIO));
  }

  atual = (): DadosFinancas => this.dados;

  observar = (fn: () => void): (() => void) => {
    this.ouvintes.add(fn);
    return () => this.ouvintes.delete(fn);
  };

  definirValorInicial(centavos: number): Promise<void> {
    return this.alterar((d) => ({ ...d, valorInicial: centavos }));
  }

  registrar(transacao: Omit<Transacao, 'id'>): Promise<void> {
    return this.alterar((d) => {
      const id = Math.max(0, ...d.transacoes.map((t) => t.id)) + 1;
      return { ...d, transacoes: [...d.transacoes, { ...transacao, id }] };
    });
  }

  excluir(id: number): Promise<void> {
    return this.alterar((d) => ({ ...d, transacoes: d.transacoes.filter((t) => t.id !== id) }));
  }

  private alterar(mudar: (d: DadosFinancas) => DadosFinancas): Promise<void> {
    const gravacao = this.fila.then(async () => {
      const novo = mudar(this.dados);
      await this.storage.set(CHAVE, novo);
      this.dados = novo;
      for (const fn of this.ouvintes) fn();
    });
    this.fila = gravacao.catch(() => {}); // uma falha não trava as próximas
    return gravacao;
  }
}

// --------------------------------------------------------------- interface

/** Evita envio duplicado e mostra uma mensagem se a gravação falhar. */
function useEnvio() {
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const enviar = async (gravar: () => Promise<void>) => {
    setErro(null);
    setSalvando(true);
    try {
      await gravar();
    } catch {
      setErro('Não foi possível salvar. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  };
  return { erro, setErro, salvando, enviar };
}

interface LivroProps {
  livro: Livro;
}

const useDados = (livro: Livro) => useSyncExternalStore(livro.observar, livro.atual);

function FormValorInicial({ livro }: LivroProps) {
  const [valor, setValor] = useState('');
  const { erro, setErro, salvando, enviar } = useEnvio();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const centavos = lerValor(valor);
    if (centavos == null) return setErro('Informe um valor válido, como 1.500,00.');
    enviar(() => livro.definirValorInicial(centavos));
  };

  return (
    <form className="ext-financas-form" onSubmit={submit}>
      <div className="due-row">
        <label className="field">
          <span>Valor inicial (R$)</span>
          <input inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
        </label>
        <button className="btn primary" disabled={salvando}>
          Começar
        </button>
      </div>
      {erro && <p className="error" role="alert">{erro}</p>}
    </form>
  );
}

/** Mostra o valor inicial; ao tocar, vira um campo. Enter salva; Esc ou sair do campo cancela. */
function ValorInicial({ livro, centavos }: LivroProps & { centavos: number }) {
  const [texto, setTexto] = useState<string | null>(null);
  const { erro, setErro, salvando, enviar } = useEnvio();

  if (texto == null)
    return (
      <button
        className="ext-financas-inicial muted"
        aria-label={`Alterar valor inicial, ${formatar(centavos)}`}
        onClick={() => {
          setErro(null);
          setTexto((centavos / 100).toFixed(2).replace('.', ','));
        }}
      >
        Inicial: {formatar(centavos)} <Pencil size={12} aria-hidden="true" />
      </button>
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const novo = lerValor(texto);
    if (novo == null) return setErro('Informe um valor válido, como 1.500,00.');
    enviar(async () => {
      await livro.definirValorInicial(novo);
      setTexto(null);
    });
  };

  return (
    <form className="field" onSubmit={submit}>
      <input
        autoFocus
        inputMode="decimal"
        enterKeyHint="done"
        aria-label="Valor inicial (R$)"
        value={texto}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setTexto(null)}
        onBlur={() => !salvando && setTexto(null)}
      />
      {erro ? (
        <small className="error" role="alert">{erro}</small>
      ) : (
        <small className="muted">Enter para salvar</small>
      )}
    </form>
  );
}

function FormTransacao({ livro, onFechar }: LivroProps & { onFechar(): void }) {
  const [tipo, setTipo] = useState<TipoTransacao>('entrada');
  const [valor, setValor] = useState('');
  const [data, setData] = useState('');
  const [descricao, setDescricao] = useState('');
  const { erro, setErro, salvando, enviar } = useEnvio();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const centavos = lerValor(valor);
    if (!centavos) return setErro('Informe um valor maior que zero, como 25,90.');
    enviar(async () => {
      await livro.registrar({
        tipo,
        centavos,
        data: data || null,
        descricao: descricao.trim() || null,
      });
      onFechar();
    });
  };

  return (
    <form className="ext-financas-form" aria-label="Nova transação" onSubmit={submit}>
      <div className="segmented" role="radiogroup" aria-label="Tipo de transação">
        {(['entrada', 'saida'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={tipo === t}
            className={tipo === t ? 'active' : ''}
            onClick={() => setTipo(t)}
          >
            {t === 'entrada' ? 'Adicionar' : 'Remover'}
          </button>
        ))}
      </div>
      <div className="due-row">
        <label className="field">
          <span>Valor (R$)</span>
          <input inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
        </label>
        <label className="field">
          <span>Data (opcional)</span>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>Descrição (opcional)</span>
        <input maxLength={DESCRICAO_MAX} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </label>
      {erro && <p className="error" role="alert">{erro}</p>}
      <div className="ext-actions">
        <button className="btn primary" disabled={salvando}>
          Salvar transação
        </button>
        <button type="button" className="btn ghost" onClick={onFechar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

interface DialogoExcluirProps {
  transacao: Transacao;
  onExcluir(): Promise<void>;
  onFechar(): void;
}

function DialogoExcluir({ transacao, onExcluir, onFechar }: DialogoExcluirProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const { erro, salvando, enviar } = useEnvio();

  // showModal prende o foco no diálogo e fecha com Esc.
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="ext-financas-dialogo"
      aria-labelledby="ext-financas-dialogo-titulo"
      onClose={onFechar}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <div>
        <h3 id="ext-financas-dialogo-titulo">Excluir transação?</h3>
        <p>
          {nomeDa(transacao)}, {formatar(transacao.centavos)}
          {transacao.data && `, ${formatarData(transacao.data)}`}
        </p>
        <p className="muted tiny">O valor atual será recalculado. Não é possível desfazer.</p>
        {erro && <p className="error" role="alert">{erro}</p>}
        <div className="ext-financas-dialogo-acoes">
          <button className="btn ghost" onClick={() => ref.current?.close()}>
            Cancelar
          </button>
          <button className="btn danger-solid" disabled={salvando} onClick={() => enviar(onExcluir)}>
            Excluir
          </button>
        </div>
      </div>
    </dialog>
  );
}

function Historico({ livro }: LivroProps) {
  const dados = useDados(livro);
  const { transacoes } = dados;
  const [excluindo, setExcluindo] = useState<Transacao | null>(null);

  if (transacoes.length === 0) return <p className="muted tiny">Nenhuma transação ainda.</p>;

  return (
    <>
      <p className="muted">Valor atual: {formatar(saldoAtual(dados))}</p>
      <ul className="ext-financas-lista" aria-label="Histórico de transações">
        {[...transacoes].reverse().map((t) => (
          <li key={t.id}>
            <span className="ext-financas-info">
              <span>{nomeDa(t)}</span>
              {t.data && <small className="muted">{formatarData(t.data)}</small>}
            </span>
            <strong className={t.tipo === 'entrada' ? 'positivo' : 'negativo'}>
              {t.tipo === 'entrada' ? '+' : '−'} {formatar(t.centavos)}
            </strong>
            <button
              className="icon-btn"
              aria-label={`Excluir ${nomeDa(t)}, ${formatar(t.centavos)}`}
              onClick={() => setExcluindo(t)}
            >
              <Trash2 size={18} />
            </button>
          </li>
        ))}
      </ul>
      {excluindo && (
        <DialogoExcluir
          key={excluindo.id}
          transacao={excluindo}
          onFechar={() => setExcluindo(null)}
          onExcluir={async () => {
            await livro.excluir(excluindo.id);
            setExcluindo(null);
          }}
        />
      )}
    </>
  );
}

function CardFinancas({ livro, openPanel, panelOpen }: LivroProps & HomeCardProps) {
  const dados = useDados(livro);
  const [formAberto, setFormAberto] = useState(false);

  if (dados.valorInicial == null) return <FormValorInicial livro={livro} />;

  const saldo = saldoAtual(dados);
  return (
    <>
      <div className="ext-financas-resumo">
        <div className="ext-financas-saldo">
          <strong className={saldo < 0 ? 'negativo' : ''} aria-label={`Valor atual: ${formatar(saldo)}`}>
            {formatar(saldo)}
          </strong>
          <ValorInicial livro={livro} centavos={dados.valorInicial} />
        </div>
        <button
          className={`icon-btn${panelOpen ? ' on' : ''}`}
          title="Histórico de transações"
          aria-label="Histórico de transações"
          onClick={openPanel}
        >
          <History size={20} />
        </button>
        {!formAberto && (
          <button className="btn primary" aria-label="Nova transação" onClick={() => setFormAberto(true)}>
            <Plus size={18} aria-hidden="true" /> Nova
          </button>
        )}
      </div>
      {formAberto && <FormTransacao livro={livro} onFechar={() => setFormAberto(false)} />}
    </>
  );
}

export default defineExtension({
  manifest: {
    id: 'financas',
    name: 'Controle financeiro',
    version: '1.0.0',
    description: 'Card na tela principal com o valor atual, entradas, saídas e histórico.',
    apiVersion: 1,
    enabledByDefault: false,
  },
  async activate(ctx) {
    const livro = await Livro.abrir(ctx.storage);
    ctx.contribute.homeCard({
      id: 'resumo',
      title: 'Controle financeiro',
      component: (props) => <CardFinancas livro={livro} {...props} />,
      panel: { title: 'Histórico de transações', component: () => <Historico livro={livro} /> },
    });
  },
});
