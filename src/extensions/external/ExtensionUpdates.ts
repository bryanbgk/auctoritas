import type { Unsubscribe } from '../../core/types';
import { readJson, writeJson, type KeyValueStore } from '../../data/storage';
import { EXTENSION_API_VERSION } from '../api';
import { fetchCatalog, newerVersions, type CatalogEntry, type CatalogVersion } from './catalog';
import { InstallError, type ExternalExtensions } from './ExternalExtensions';

/**
 * Avisa quando há versão nova, no catálogo oficial, de uma extensão instalada.
 * Só avisa: quem decide atualizar é o usuário, porque uma versão nova pode
 * mudar o que ele vê.
 */

/** Por id de extensão: as versões mais novas que a instalada, da mais nova para a mais antiga. */
export type AvailableUpdates = Record<string, CatalogVersion[]>;

interface Saved {
  /** Quando o catálogo foi lido pela última vez (ms). */
  checkedAt: number;
  entries: CatalogEntry[];
}

const KEY = 'extensions.updates.v1';
export const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export class ExtensionUpdates {
  private saved: Saved = { checkedAt: 0, entries: [] };
  private loaded = false;
  private checking: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  private snapshot: AvailableUpdates = {};

  constructor(
    private store: KeyValueStore,
    private externals: ExternalExtensions,
    private fetcher: typeof fetch = (...args) => fetch(...args),
    private now: () => number = Date.now,
  ) {
    // Instalar, atualizar ou remover muda o que falta atualizar.
    externals.subscribe(() => this.changed());
  }

  subscribe = (fn: () => void): Unsubscribe => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = () => this.snapshot;

  private changed() {
    const next: AvailableUpdates = {};
    for (const r of this.externals.getSnapshot().installed) {
      const entry = r.source === 'catalog' && this.saved.entries.find((e) => e.id === r.id);
      const versions = entry ? newerVersions(entry, r.version, EXTENSION_API_VERSION) : [];
      if (versions.length) next[r.id] = versions;
    }
    this.snapshot = next;
    for (const l of this.listeners) l();
  }

  /**
   * Lê o catálogo no máximo uma vez por dia, e só se houver extensão instalada
   * por ele. Sem internet, fica com o último resultado e tenta de novo na
   * próxima chamada. Nunca lança erro: roda em segundo plano.
   */
  checkIfDue(): Promise<void> {
    this.checking ??= this.check()
      .catch((err) => console.warn('[extensões] não foi possível procurar atualizações', err))
      .finally(() => (this.checking = null));
    return this.checking;
  }

  private async check(): Promise<void> {
    if (!this.loaded) {
      const saved = await readJson<Saved>(this.store, KEY, this.saved);
      this.loaded = true;
      // Uma leitura manual pode ter terminado enquanto isso; ela é mais nova.
      if (!this.saved.checkedAt) this.saved = saved;
      this.changed();
    }
    if (!this.externals.getSnapshot().installed.some((r) => r.source === 'catalog')) return;
    // abs: se o relógio do aparelho voltar, não fica sem procurar até lá.
    if (Math.abs(this.now() - this.saved.checkedAt) < CHECK_INTERVAL_MS) return;
    await this.refresh();
  }

  /** Lê o catálogo agora. Lança CatalogError se não conseguir. */
  async refresh(): Promise<CatalogEntry[]> {
    const entries = await fetchCatalog(this.fetcher);
    this.saved = { checkedAt: this.now(), entries };
    this.changed();
    await writeJson(this.store, KEY, this.saved);
    return entries;
  }

  /**
   * Atualiza para a versão mais nova. Lê o catálogo antes, para não instalar
   * uma versão que foi retirada depois do aviso. Devolve a versão instalada.
   */
  async update(id: string): Promise<string> {
    const entries = await this.refresh();
    const entry = entries.find((e) => e.id === id);
    const version = this.snapshot[id]?.[0];
    if (!entry || !version) throw new InstallError('Esta atualização não está mais disponível no catálogo.');
    await this.externals.installFromCatalog(entry, version);
    return version.version;
  }
}
