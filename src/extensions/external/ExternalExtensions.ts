import type { Unsubscribe } from '../../core/types';
import { readJson, writeJson, type KeyValueStore } from '../../data/storage';
import { EXTENSION_API_VERSION, type Extension } from '../api';
import type { ExtensionHost } from '../ExtensionHost';
import { compareVersions, fileUrl, type CatalogEntry, type CatalogVersion } from './catalog';

/**
 * Extensões externas instaladas no aparelho.
 *
 * - "catalog": baixadas do catálogo oficial, fixadas num commit e conferidas
 *   pelo SHA-256 antes de instalar.
 * - "dev": instaladas de uma URL qualquer (ex.: servidor de desenvolvimento
 *   no PC). Não são verificadas; servem para quem está criando a extensão.
 *
 * O código fica salvo no aparelho (funciona offline) e é carregado como
 * módulo ES na abertura do app.
 */

export interface InstalledExtension {
  id: string;
  name: string;
  description: string;
  version: string;
  apiVersion: number;
  source: 'catalog' | 'dev';
  /** catálogo: repositório e commit */
  repo?: string;
  ref?: string;
  /** dev: URL do manifest.json */
  manifestUrl?: string;
  code: string;
  style: string | null;
  installedAt: string;
}

/** manifest.json servido pela extensão (modo desenvolvimento). */
export interface DevManifest {
  id: string;
  name: string;
  version: string;
  description?: string;
  apiVersion: number;
  main: string;
  style?: string;
}

export type ModuleEvaluator = (code: string) => Promise<{ default?: unknown }>;

/** Carrega o código como módulo ES via URL blob. */
export const blobEvaluator: ModuleEvaluator = async (code) => {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try {
    return await import(/* @vite-ignore */ url);
  } finally {
    URL.revokeObjectURL(url);
  }
};

const KEY = 'extensions.external.v1';
const ID_RE = /^[a-z0-9][a-z0-9.-]{1,63}$/;
const MAX_CODE = 2_000_000;

export class InstallError extends Error {}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class ExternalExtensions {
  private records: InstalledExtension[] = [];
  private loaded = false;
  private errors = new Map<string, string>();
  private listeners = new Set<() => void>();
  private snapshot: { installed: InstalledExtension[]; errors: Record<string, string> } = {
    installed: [],
    errors: {},
  };

  constructor(
    private store: KeyValueStore,
    private host: ExtensionHost,
    private fetcher: typeof fetch = (...args) => fetch(...args),
    private evaluate: ModuleEvaluator = blobEvaluator,
  ) {}

  // ------------------------------------------------------------ leitura (UI)

  subscribe = (fn: () => void): Unsubscribe => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = () => this.snapshot;

  private changed() {
    this.snapshot = { installed: [...this.records], errors: Object.fromEntries(this.errors) };
    for (const l of this.listeners) l();
  }

  // ---------------------------------------------------------- ciclo de vida

  /** Carrega todas as instaladas (uma vez, na abertura do app). */
  async loadAll(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    this.records = await readJson<InstalledExtension[]>(this.store, KEY, []);
    for (const r of this.records) await this.activateRecord(r);
    this.changed();
  }

  private async activateRecord(r: InstalledExtension): Promise<void> {
    try {
      const ext = await this.toExtension(r.code, r.id);
      injectStyle(r.id, r.style);
      await this.host.add(ext, r.source);
      this.errors.delete(r.id);
    } catch (err) {
      console.error(`[ext:${r.id}] falha ao carregar`, err);
      this.errors.set(r.id, err instanceof Error ? err.message : String(err));
    }
  }

  private async toExtension(code: string, expectedId: string): Promise<Extension> {
    let mod: { default?: unknown };
    try {
      mod = await this.evaluate(code);
    } catch (err) {
      throw new InstallError(`Código da extensão com erro: ${err instanceof Error ? err.message : err}`);
    }
    const ext = mod.default as Extension | undefined;
    if (!ext || typeof ext !== 'object' || typeof ext.activate !== 'function' || !ext.manifest)
      throw new InstallError('O arquivo não exporta uma extensão (export default defineExtension(...)).');
    if (ext.manifest.id !== expectedId)
      throw new InstallError(`O código é da extensão "${ext.manifest.id}", esperado "${expectedId}".`);
    if (ext.manifest.apiVersion !== EXTENSION_API_VERSION)
      throw new InstallError(
        `Requer apiVersion ${ext.manifest.apiVersion}; este app oferece ${EXTENSION_API_VERSION}.`,
      );
    return ext;
  }

  private async download(url: string): Promise<string> {
    let res: Response;
    try {
      res = await this.fetcher(url, { cache: 'no-store' });
    } catch {
      throw new InstallError(`Não foi possível baixar ${url}. Verifique a conexão.`);
    }
    if (!res.ok) throw new InstallError(`Falha ao baixar ${url} (HTTP ${res.status}).`);
    const text = await res.text();
    if (text.length > MAX_CODE) throw new InstallError('Arquivo da extensão grande demais.');
    return text;
  }

  private async save(record: InstalledExtension) {
    // Ativa ANTES de gravar: se o código não carregar, nada é instalado.
    const ext = await this.toExtension(record.code, record.id);
    injectStyle(record.id, record.style);
    await this.host.add(ext, record.source);
    this.records = [...this.records.filter((r) => r.id !== record.id), record];
    this.errors.delete(record.id);
    await writeJson(this.store, KEY, this.records);
    this.changed();
  }

  // ------------------------------------------------------------- instalação

  /** Instala (ou atualiza) a partir do catálogo oficial, conferindo os hashes. */
  async installFromCatalog(entry: CatalogEntry, v: CatalogVersion): Promise<void> {
    if (v.apiVersion !== EXTENSION_API_VERSION)
      throw new InstallError(`Esta versão requer a API ${v.apiVersion}; o app oferece ${EXTENSION_API_VERSION}.`);
    if (this.host.has(entry.id) && !this.records.some((r) => r.id === entry.id))
      throw new InstallError(`Já existe uma extensão interna com o id "${entry.id}".`);
    const code = await this.download(fileUrl(entry.repo, v.ref, v.main));
    if ((await sha256Hex(code)) !== v.sha256.main)
      throw new InstallError('O arquivo baixado não confere com o aprovado no catálogo (SHA-256). Instalação cancelada.');
    let style: string | null = null;
    if (v.style) {
      style = await this.download(fileUrl(entry.repo, v.ref, v.style));
      if ((await sha256Hex(style)) !== v.sha256.style)
        throw new InstallError('O CSS baixado não confere com o aprovado no catálogo (SHA-256). Instalação cancelada.');
    }
    await this.save({
      id: entry.id,
      name: entry.name,
      description: entry.description,
      version: v.version,
      apiVersion: v.apiVersion,
      source: 'catalog',
      repo: entry.repo,
      ref: v.ref,
      code,
      style,
      installedAt: new Date().toISOString(),
    });
  }

  /** Modo desenvolvimento: instala a partir da URL de um manifest.json (sem verificação). */
  async installFromUrl(manifestUrl: string): Promise<InstalledExtension> {
    let url: URL;
    try {
      url = new URL(manifestUrl.trim());
    } catch {
      throw new InstallError('URL inválida.');
    }
    if (!/^https?:$/.test(url.protocol)) throw new InstallError('Use uma URL http:// ou https://.');
    let manifest: DevManifest;
    try {
      manifest = JSON.parse(await this.download(`${url.href}${url.search ? '&' : '?'}t=${Date.now()}`));
    } catch (err) {
      throw err instanceof InstallError ? err : new InstallError('O manifest.json não é um JSON válido.');
    }
    if (!manifest || !ID_RE.test(manifest.id ?? '') || !manifest.main)
      throw new InstallError('manifest.json sem "id" válido ou sem "main".');
    if (this.host.has(manifest.id) && !this.records.some((r) => r.id === manifest.id))
      throw new InstallError(`Já existe uma extensão interna com o id "${manifest.id}".`);
    const bust = `?t=${Date.now()}`;
    const code = await this.download(new URL(manifest.main, url).href + bust);
    const style = manifest.style ? await this.download(new URL(manifest.style, url).href + bust) : null;
    const record: InstalledExtension = {
      id: manifest.id,
      name: manifest.name ?? manifest.id,
      description: manifest.description ?? '',
      version: manifest.version ?? '0.0.0',
      apiVersion: manifest.apiVersion,
      source: 'dev',
      manifestUrl: url.href,
      code,
      style,
      installedAt: new Date().toISOString(),
    };
    await this.save(record);
    return record;
  }

  /** Baixa de novo uma extensão de desenvolvimento (depois de recompilar). */
  async reloadDev(id: string): Promise<void> {
    const r = this.records.find((x) => x.id === id);
    if (!r?.manifestUrl) throw new InstallError('Só extensões de desenvolvimento podem ser recarregadas.');
    await this.installFromUrl(r.manifestUrl);
  }

  async uninstall(id: string): Promise<void> {
    if (this.host.has(id) && this.records.some((r) => r.id === id)) await this.host.remove(id);
    removeStyle(id);
    this.records = this.records.filter((r) => r.id !== id);
    this.errors.delete(id);
    await writeJson(this.store, KEY, this.records);
    this.changed();
  }

  installed(id: string): InstalledExtension | undefined {
    return this.records.find((r) => r.id === id);
  }

  /** Há versão mais nova no catálogo do que a instalada? */
  static hasUpdate(installed: InstalledExtension | undefined, v: CatalogVersion | null): boolean {
    return !!installed && !!v && installed.source === 'catalog' && compareVersions(v.version, installed.version) > 0;
  }
}

function injectStyle(id: string, css: string | null) {
  if (typeof document === 'undefined') return;
  removeStyle(id);
  if (!css) return;
  const el = document.createElement('style');
  el.dataset.auctoritasExt = id;
  el.textContent = css;
  document.head.appendChild(el);
}

function removeStyle(id: string) {
  if (typeof document === 'undefined') return;
  document.head.querySelectorAll(`style[data-auctoritas-ext="${CSS.escape(id)}"]`).forEach((el) => el.remove());
}
