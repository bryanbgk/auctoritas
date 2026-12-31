/**
 * Catálogo oficial de extensões: um arquivo JSON mantido por código no
 * repositório github.com/bryanbgk/auctoritas-extensions (fora do app, então
 * atualizar a lista não gera build nem versão nova do Auctoritas).
 *
 * Cada versão aponta para um COMMIT fixo do repositório da extensão e traz o
 * SHA-256 dos arquivos. O app só instala se o hash bater: o que foi aprovado
 * no catálogo é exatamente o que roda no aparelho.
 */

export const CATALOG_URL =
  'https://raw.githubusercontent.com/bryanbgk/auctoritas-extensions/main/extensions.json';

export interface CatalogVersion {
  version: string;
  apiVersion: number;
  /** Commit (SHA completo, 40 caracteres) do repositório da extensão. */
  ref: string;
  /** Caminho do JS dentro do repositório, ex.: 'dist/extension.js'. */
  main: string;
  /** Caminho do CSS (opcional), ex.: 'dist/extension.css'. */
  style?: string;
  sha256: { main: string; style?: string };
  releasedAt?: string;
  notes?: string;
}

export interface CatalogEntry {
  id: string;
  name: string;
  description: string;
  author: string;
  /** https://github.com/<dono>/<repositório> */
  repo: string;
  versions: CatalogVersion[];
}

export interface CatalogFile {
  schemaVersion: 1;
  extensions: CatalogEntry[];
}

const SHA_RE = /^[0-9a-f]{40}$/;
const HASH_RE = /^[0-9a-f]{64}$/;
const REPO_RE = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/;
const PATH_RE = /^(?!\/)(?!.*\.\.)[\w./-]+$/;

export class CatalogError extends Error {}

/** Compara versões semver simples (1.2.3). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
  const pb = b.split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

export function repoParts(repo: string): { owner: string; name: string } {
  const m = REPO_RE.exec(repo);
  if (!m) throw new CatalogError(`Repositório inválido: ${repo}`);
  return { owner: m[1], name: m[2] };
}

/** URL do arquivo cru no GitHub, fixado no commit. */
export function fileUrl(repo: string, ref: string, path: string): string {
  const { owner, name } = repoParts(repo);
  return `https://raw.githubusercontent.com/${owner}/${name}/${ref}/${path}`;
}

/** Valida o JSON do catálogo; entradas inválidas são descartadas (com aviso). */
export function parseCatalog(raw: unknown): CatalogEntry[] {
  const file = raw as Partial<CatalogFile> | null;
  if (!file || file.schemaVersion !== 1 || !Array.isArray(file.extensions))
    throw new CatalogError('Formato do catálogo não reconhecido.');
  const out: CatalogEntry[] = [];
  for (const e of file.extensions) {
    try {
      if (!e || typeof e.id !== 'string' || typeof e.name !== 'string') throw new Error('id/nome');
      repoParts(e.repo);
      const versions = (Array.isArray(e.versions) ? e.versions : []).filter(
        (v) =>
          v &&
          typeof v.version === 'string' &&
          typeof v.apiVersion === 'number' &&
          SHA_RE.test(v.ref) &&
          PATH_RE.test(v.main) &&
          HASH_RE.test(v.sha256?.main ?? '') &&
          (!v.style || (PATH_RE.test(v.style) && HASH_RE.test(v.sha256?.style ?? ''))),
      ).map((v) => ({ ...v, notes: typeof v.notes === 'string' ? v.notes : undefined }));
      if (!versions.length) throw new Error('sem versões válidas');
      out.push({
        id: e.id,
        name: e.name,
        description: String(e.description ?? ''),
        author: String(e.author ?? ''),
        repo: e.repo,
        versions,
      });
    } catch (err) {
      console.warn('[catálogo] entrada ignorada', e?.id, err);
    }
  }
  return out;
}

/** Versões compatíveis com a API do app, da mais nova para a mais antiga. */
function compatibleVersions(entry: CatalogEntry, apiVersion: number): CatalogVersion[] {
  return entry.versions
    .filter((v) => v.apiVersion === apiVersion)
    .sort((a, b) => compareVersions(b.version, a.version));
}

/** Versão mais nova compatível com a API do app, ou null. */
export function latestCompatible(entry: CatalogEntry, apiVersion: number): CatalogVersion | null {
  return compatibleVersions(entry, apiVersion)[0] ?? null;
}

/** Versões compatíveis mais novas que `installed`, da mais nova para a mais antiga. */
export function newerVersions(entry: CatalogEntry, installed: string, apiVersion: number): CatalogVersion[] {
  return compatibleVersions(entry, apiVersion).filter((v) => compareVersions(v.version, installed) > 0);
}

export async function fetchCatalog(fetcher: typeof fetch = fetch, url = CATALOG_URL): Promise<CatalogEntry[]> {
  let res: Response;
  try {
    res = await fetcher(`${url}?t=${Date.now()}`, { cache: 'no-store' });
  } catch {
    throw new CatalogError('Sem conexão com o catálogo. Verifique a internet.');
  }
  if (!res.ok) throw new CatalogError(`Catálogo indisponível (HTTP ${res.status}).`);
  return parseCatalog(await res.json());
}
