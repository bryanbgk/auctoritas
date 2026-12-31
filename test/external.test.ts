import { describe, expect, it, vi } from 'vitest';
import { EventBus, type AppEvents } from '../src/core/events';
import type { User } from '../src/core/types';
import { LocalTaskRepository } from '../src/data/local/LocalTaskRepository';
import { MemoryStore } from '../src/data/storage';
import prioridade from '../src/extensions/builtin/prioridade';
import {
  CATALOG_URL,
  compareVersions,
  fileUrl,
  latestCompatible,
  parseCatalog,
  type CatalogEntry,
} from '../src/extensions/external/catalog';
import { ExternalExtensions, sha256Hex, type ModuleEvaluator } from '../src/extensions/external/ExternalExtensions';
import { CHECK_INTERVAL_MS, ExtensionUpdates } from '../src/extensions/external/ExtensionUpdates';
import { ExtensionHost } from '../src/extensions/ExtensionHost';
import { createTestEnv } from '../sdk/testing';

const user: User = { id: 'u1', email: 'a@b.co', displayName: 'A', createdAt: '' };
const REF = 'a'.repeat(40);

/** Código de uma extensão externa mínima (como sairia do build do SDK). */
const extCode = (id: string, version = '1.0.0', apiVersion = 1) => `
export default {
  manifest: { id: ${JSON.stringify(id)}, name: 'Teste ${id}', version: ${JSON.stringify(version)}, description: 'd', apiVersion: ${apiVersion} },
  activate(ctx) {
    ctx.contribute.cardBadge(() => ({ label: 'externa ${version}' }));
  },
};`;

/** Executa o código como módulo (no app real isso é feito via URL blob). */
const dataUrlEvaluator: ModuleEvaluator = (code) =>
  import(/* @vite-ignore */ `data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`);

function fakeFetch(files: Record<string, string>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input).replace(/\?t=\d+$/, '');
    const body = files[url];
    return body == null
      ? new Response('não encontrado', { status: 404 })
      : new Response(body, { status: 200 });
  }) as typeof fetch;
}

async function setup(files: Record<string, string> = {}) {
  const store = new MemoryStore();
  const events = new EventBus<AppEvents>();
  const tasks = new LocalTaskRepository(store, events);
  const host = new ExtensionHost([prioridade], { tasks, events, store });
  await host.start(user);
  const ext = new ExternalExtensions(store, host, fakeFetch(files), dataUrlEvaluator);
  return { store, events, tasks, host, ext };
}

async function entryFor(id: string, code: string, css?: string, version = '1.0.0'): Promise<CatalogEntry> {
  return {
    id,
    name: `Teste ${id}`,
    description: 'd',
    author: 'alguém',
    repo: 'https://github.com/alguem/ext-teste',
    versions: [
      {
        version,
        apiVersion: 1,
        ref: REF,
        main: 'dist/extension.js',
        ...(css ? { style: 'dist/extension.css' } : {}),
        sha256: { main: await sha256Hex(code), ...(css ? { style: await sha256Hex(css) } : {}) },
      },
    ],
  };
}

describe('catálogo', () => {
  it('monta URLs fixadas no commit e compara versões', () => {
    expect(fileUrl('https://github.com/bryanbgk/auctoritas-ext-kanban', REF, 'dist/extension.js')).toBe(
      `https://raw.githubusercontent.com/bryanbgk/auctoritas-ext-kanban/${REF}/dist/extension.js`,
    );
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0);
  });

  it('descarta entradas inválidas e escolhe a versão compatível mais nova', async () => {
    const good = await entryFor('boa', extCode('boa'));
    const entries = parseCatalog({
      schemaVersion: 1,
      extensions: [
        { ...good, versions: [...good.versions, { ...good.versions[0], version: '2.0.0', apiVersion: 2 }, { ...good.versions[0], version: '1.2.0' }] },
        { ...good, id: 'ref-curto', versions: [{ ...good.versions[0], ref: 'main' }] },
        { ...good, id: 'repo-ruim', repo: 'https://gitlab.com/x/y' },
        { ...good, id: 'caminho-ruim', versions: [{ ...good.versions[0], main: '../fora.js' }] },
      ],
    });
    expect(entries.map((e) => e.id)).toEqual(['boa']);
    expect(latestCompatible(entries[0], 1)?.version).toBe('1.2.0');
    expect(latestCompatible(entries[0], 3)).toBeNull();
    expect(() => parseCatalog({ extensions: [] })).toThrow();
  });
});

describe('instalação de extensões externas', () => {
  it('instala do catálogo conferindo SHA-256, ativa e sobrevive a reabrir o app', async () => {
    const code = extCode('ext-teste');
    const css = '.ext-ext-teste-x { color: red; }';
    const entry = await entryFor('ext-teste', code, css);
    const base = `https://raw.githubusercontent.com/alguem/ext-teste/${REF}/dist/`;
    const { store, events, tasks, host, ext } = await setup({ [base + 'extension.js']: code, [base + 'extension.css']: css });

    await ext.installFromCatalog(entry, entry.versions[0]);
    expect(host.getInfo().find((i) => i.extension.manifest.id === 'ext-teste')).toMatchObject({ source: 'catalog', enabled: true, active: true });
    const t = await tasks.create('u1', { title: 'X' });
    expect(host.badgesFor(t).map((b) => b.label)).toEqual(['externa 1.0.0']);
    expect(ext.getSnapshot().installed[0]).toMatchObject({ id: 'ext-teste', version: '1.0.0', ref: REF, style: css });

    // "Reabre o app": novo host e novo gerenciador lendo do mesmo armazenamento.
    const host2 = new ExtensionHost([prioridade], { tasks, events, store });
    await host2.start(user);
    const ext2 = new ExternalExtensions(store, host2, fakeFetch({}), dataUrlEvaluator);
    await ext2.loadAll();
    expect(host2.badgesFor(t).map((b) => b.label)).toEqual(['externa 1.0.0']);
  });

  it('recusa arquivo adulterado (hash diferente) e não instala nada', async () => {
    const entry = await entryFor('ext-teste', extCode('ext-teste'));
    const url = `https://raw.githubusercontent.com/alguem/ext-teste/${REF}/dist/extension.js`;
    const { host, ext } = await setup({ [url]: extCode('ext-teste') + '\n// alterado' });
    await expect(ext.installFromCatalog(entry, entry.versions[0])).rejects.toThrow(/SHA-256/);
    expect(host.has('ext-teste')).toBe(false);
    expect(ext.getSnapshot().installed).toEqual([]);
  });

  it('recusa código de outra extensão, apiVersion diferente e id de extensão interna', async () => {
    const outro = extCode('outra');
    const e1 = await entryFor('ext-teste', outro);
    const url = `https://raw.githubusercontent.com/alguem/ext-teste/${REF}/dist/extension.js`;
    const s1 = await setup({ [url]: outro });
    await expect(s1.ext.installFromCatalog(e1, e1.versions[0])).rejects.toThrow(/"outra"/);

    const futura = extCode('ext-teste', '1.0.0', 2);
    const e2 = await entryFor('ext-teste', futura);
    const s2 = await setup({ [url]: futura });
    await expect(s2.ext.installFromCatalog(e2, e2.versions[0])).rejects.toThrow(/apiVersion/);

    const e3 = await entryFor('prioridade', extCode('prioridade'));
    const s3 = await setup({});
    await expect(s3.ext.installFromCatalog(e3, e3.versions[0])).rejects.toThrow(/interna/);
  });

  it('atualiza para versão nova e desinstala', async () => {
    const v1 = extCode('ext-teste', '1.0.0');
    const v2 = extCode('ext-teste', '1.1.0');
    const url = `https://raw.githubusercontent.com/alguem/ext-teste/${REF}/dist/extension.js`;
    const { tasks, host, ext } = await setup({ [url]: v1 });
    const e1 = await entryFor('ext-teste', v1);
    await ext.installFromCatalog(e1, e1.versions[0]);

    const e2 = await entryFor('ext-teste', v2, undefined, '1.1.0');
    expect(ExternalExtensions.hasUpdate(ext.installed('ext-teste'), e2.versions[0])).toBe(true);
    const s2 = new ExternalExtensions((ext as unknown as { store: MemoryStore }).store, host, fakeFetch({ [url]: v2 }), dataUrlEvaluator);
    await s2.loadAll();
    await s2.installFromCatalog(e2, e2.versions[0]);
    const t = await tasks.create('u1', { title: 'X' });
    expect(host.badgesFor(t).map((b) => b.label)).toEqual(['externa 1.1.0']);

    await s2.uninstall('ext-teste');
    expect(host.has('ext-teste')).toBe(false);
    expect(host.badgesFor(t)).toEqual([]);
  });

  it('modo desenvolvimento: instala pela URL do manifest.json e recarrega', async () => {
    const files: Record<string, string> = {
      'http://192.168.0.10:5174/manifest.json': JSON.stringify({ id: 'dev-ext', name: 'Dev', version: '0.1.0', apiVersion: 1, main: 'extension.js' }),
      'http://192.168.0.10:5174/extension.js': extCode('dev-ext', '0.1.0'),
    };
    const { host, ext, tasks } = await setup(files);
    const r = await ext.installFromUrl('http://192.168.0.10:5174/manifest.json');
    expect(r).toMatchObject({ id: 'dev-ext', source: 'dev', version: '0.1.0' });
    expect(host.getInfo().find((i) => i.extension.manifest.id === 'dev-ext')?.source).toBe('dev');

    files['http://192.168.0.10:5174/extension.js'] = extCode('dev-ext', '0.2.0');
    files['http://192.168.0.10:5174/manifest.json'] = JSON.stringify({ id: 'dev-ext', name: 'Dev', version: '0.2.0', apiVersion: 1, main: 'extension.js' });
    await ext.reloadDev('dev-ext');
    const t = await tasks.create('u1', { title: 'X' });
    expect(host.badgesFor(t).map((b) => b.label)).toEqual(['externa 0.2.0']);
    await expect(ext.installFromUrl('ftp://x/manifest.json')).rejects.toThrow(/http/);
  });
});

describe('aviso de atualização', () => {
  const url = `https://raw.githubusercontent.com/alguem/ext-teste/${REF}/dist/extension.js`;
  const catalogJson = (...extensions: CatalogEntry[]) => JSON.stringify({ schemaVersion: 1, extensions });

  /** 1.0.0 instalada; o catálogo oferece as versões pedidas. */
  async function comInstalada() {
    const files: Record<string, string> = { [url]: extCode('ext-teste', '1.0.0') };
    const { store, host, ext } = await setup(files);
    const base = await entryFor('ext-teste', files[url]);
    await ext.installFromCatalog(base, base.versions[0]);

    const relogio = { agora: 1_000 * CHECK_INTERVAL_MS };
    const fetcher = vi.fn(fakeFetch(files));
    const novo = () => new ExtensionUpdates(store, ext, fetcher, () => relogio.agora);
    const publicar = async (...versoes: [version: string, notes?: unknown, apiVersion?: number][]) => {
      const nova = extCode('ext-teste', versoes[0][0]);
      files[url] = nova;
      const { versions, ...resto } = await entryFor('ext-teste', nova);
      files[CATALOG_URL] = catalogJson({
        ...resto,
        versions: versoes.map(([version, notes, apiVersion = 1]) => ({ ...versions[0], version, apiVersion, notes: notes as string })),
      });
    };
    return { files, host, ext, relogio, fetcher, novo, publicar };
  }

  it('mostra as versões mais novas e compatíveis, com as notas de todas', async () => {
    const { novo, publicar } = await comInstalada();
    await publicar(['1.2.0', 'Edição'], ['1.0.0', 'Primeira'], ['1.1.0', { invalida: true }], ['2.0.0', 'Outra API', 2]);
    const updates = novo();
    await updates.checkIfDue();
    expect(updates.getSnapshot()['ext-teste'].map((v) => [v.version, v.notes])).toEqual([['1.2.0', 'Edição'], ['1.1.0', undefined]]);
  });

  it('procura uma vez por dia e guarda o resultado ao reabrir o app', async () => {
    const { novo, publicar, relogio, fetcher } = await comInstalada();
    await publicar(['1.1.0']);
    const updates = novo();
    await Promise.all([updates.checkIfDue(), updates.checkIfDue()]);
    await updates.checkIfDue();
    expect(fetcher).toHaveBeenCalledTimes(1);

    const reaberto = novo();
    await reaberto.checkIfDue();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(Object.keys(reaberto.getSnapshot())).toEqual(['ext-teste']);

    relogio.agora += CHECK_INTERVAL_MS;
    await reaberto.checkIfDue();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('sem internet não quebra nem perde o aviso, e tenta de novo depois', async () => {
    const { files, novo, publicar, relogio } = await comInstalada();
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const updates = novo();
    await updates.checkIfDue(); // catálogo fora do ar
    expect(updates.getSnapshot()).toEqual({});
    await publicar(['1.1.0']);
    await updates.checkIfDue(); // sem esperar um dia
    expect(Object.keys(updates.getSnapshot())).toEqual(['ext-teste']);

    delete files[CATALOG_URL];
    relogio.agora += CHECK_INTERVAL_MS;
    await updates.checkIfDue();
    expect(Object.keys(updates.getSnapshot())).toEqual(['ext-teste']);
    aviso.mockRestore();
  });

  it('não acessa a internet sem extensão do catálogo instalada', async () => {
    const { store, ext } = await setup();
    const fetcher = vi.fn(fakeFetch({}));
    await new ExtensionUpdates(store, ext, fetcher).checkIfDue();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('atualiza e o aviso some', async () => {
    const { novo, publicar, ext, host } = await comInstalada();
    await publicar(['1.1.0']);
    const updates = novo();
    await updates.checkIfDue();
    let mudou = 0;
    updates.subscribe(() => mudou++);
    expect(await updates.update('ext-teste')).toBe('1.1.0');
    expect(ext.installed('ext-teste')?.version).toBe('1.1.0');
    expect(host.has('ext-teste')).toBe(true);
    expect(updates.getSnapshot()).toEqual({});
    expect(mudou).toBeGreaterThan(0);
  });

  it('não instala uma versão retirada do catálogo depois do aviso', async () => {
    const { novo, publicar, ext } = await comInstalada();
    await publicar(['1.1.0']);
    const updates = novo();
    await updates.checkIfDue();
    await publicar(['1.0.0']);
    await expect(updates.update('ext-teste')).rejects.toThrow(/não está mais disponível/);
    expect(ext.installed('ext-teste')?.version).toBe('1.0.0');
    expect(updates.getSnapshot()).toEqual({});
  });
});

describe('SDK de testes (sdk/testing.ts)', () => {
  it('roda uma extensão sem o app', async () => {
    const env = createTestEnv();
    const ctx = await env.activate(prioridade);
    const t = await env.createTask({ title: 'A' });
    const u = await ctx.tasks.setData(t.id, { nivel: 'alta' });
    expect(env.badgesFor(u).map((b) => b.label)).toEqual(['Prioridade alta']);
    expect(env.contributions.editorSections).toHaveLength(1);
  });
});
