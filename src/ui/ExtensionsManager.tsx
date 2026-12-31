import { CircleArrowUp, ExternalLink, RefreshCw, Store, Trash2, Wrench } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { EXTENSION_API_VERSION } from '../extensions/api';
import { latestCompatible, type CatalogEntry } from '../extensions/external/catalog';
import { ExternalExtensions } from '../extensions/external/ExternalExtensions';
import { useServices } from './App';
import { useExtensionInfo } from './extensions';

const SOURCE_LABEL = { builtin: 'interna', catalog: 'catálogo', dev: 'desenvolvimento' } as const;

/** Configurações → Extensões: instaladas, catálogo oficial e instalação por URL. */
export function ExtensionsManager() {
  const { extensions, externals, updates } = useServices();
  const info = useExtensionInfo();
  const ext = useSyncExternalStore(externals.subscribe, externals.getSnapshot);

  const available = useSyncExternalStore(updates.subscribe, updates.getSnapshot);

  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [devUrl, setDevUrl] = useState('');
  const [devOpen, setDevOpen] = useState(false);

  async function run(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    setMessage(null);
    try {
      await fn();
      if (ok) setMessage({ text: ok });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : String(err), error: true });
    } finally {
      setBusy(null);
    }
  }

  const loadCatalog = () =>
    run('catalog', async () => {
      setCatalogOpen(true);
      setCatalog(await updates.refresh());
    });

  const update = (id: string, name: string) =>
    run(`install:${id}`, async () => {
      const version = await updates.update(id);
      setMessage({ text: `${name} atualizada para a versão ${version}.` });
    });

  const failed = Object.entries(ext.errors).filter(([id]) => !info.some((i) => i.extension.manifest.id === id));

  return (
    <>
      <div className="settings-card">
        {info.map(({ extension: { manifest }, enabled, error, source }) => {
          const rec = ext.installed.find((r) => r.id === manifest.id);
          const newer = available[manifest.id];
          return (
            <div key={manifest.id} className="ext-row">
              <label className="switch-row">
                <span>
                  <strong>
                    {manifest.name} <small className="muted">v{manifest.version}</small>
                  </strong>
                  <small className="muted">{manifest.description}</small>
                  <small className={`ext-source ${source}`}>{SOURCE_LABEL[source]}</small>
                  {error && <small className="error">{error}</small>}
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={enabled}
                  aria-label={`Ligar ${manifest.name}`}
                  onChange={(e) => extensions.setEnabled(manifest.id, e.target.checked)}
                />
              </label>
              {newer && (
                <div className="ext-update">
                  <strong>Versão {newer[0].version} disponível</strong>
                  {newer.map((v) =>
                    v.notes ? (
                      <p key={v.version} className="muted tiny">
                        {newer.length > 1 && <b>{v.version}: </b>}
                        {v.notes}
                      </p>
                    ) : null,
                  )}
                  <button className="btn primary" disabled={!!busy} onClick={() => update(manifest.id, manifest.name)}>
                    <CircleArrowUp size={16} /> {busy === `install:${manifest.id}` ? 'Atualizando…' : 'Atualizar'}
                  </button>
                </div>
              )}
              {rec && (
                <div className="ext-row-actions">
                  {rec.source === 'dev' && (
                    <button
                      className="btn ghost"
                      disabled={!!busy}
                      onClick={() => run(`reload:${rec.id}`, () => externals.reloadDev(rec.id), `${rec.name} recarregada.`)}
                    >
                      <RefreshCw size={16} /> {busy === `reload:${rec.id}` ? 'Recarregando…' : 'Recarregar'}
                    </button>
                  )}
                  <button
                    className="btn ghost danger-text"
                    disabled={!!busy}
                    onClick={() => run(`rm:${rec.id}`, () => externals.uninstall(rec.id), `${rec.name} removida.`)}
                  >
                    <Trash2 size={16} /> Remover
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {failed.map(([id, err]) => (
          <div key={id} className="ext-row">
            <span className="error tiny">
              “{id}” não carregou: {err}
            </span>
            <button className="btn ghost danger-text" onClick={() => run(`rm:${id}`, () => externals.uninstall(id))}>
              <Trash2 size={16} /> Remover
            </button>
          </div>
        ))}
      </div>

      {message && (
        <p className={message.error ? 'error' : 'ok-text'} role={message.error ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}

      <div className="settings-card">
        <div className="status-row">
          <span>
            <strong>Catálogo oficial</strong>
            <small className="muted">Extensões aprovadas, verificadas antes de instalar.</small>
          </span>
          <button className="btn ghost" disabled={busy === 'catalog'} onClick={loadCatalog}>
            <Store size={16} /> {catalogOpen ? 'Atualizar' : 'Ver'}
          </button>
        </div>
        {catalogOpen && busy === 'catalog' && <p className="muted tiny">Carregando catálogo…</p>}
        {catalogOpen && catalog && catalog.length === 0 && <p className="muted tiny">Nenhuma extensão no catálogo ainda.</p>}
        {catalogOpen &&
          catalog?.map((entry) => {
            const v = latestCompatible(entry, EXTENSION_API_VERSION);
            const rec = ext.installed.find((r) => r.id === entry.id);
            const outdated = ExternalExtensions.hasUpdate(rec, v);
            const key = `install:${entry.id}`;
            return (
              <div key={entry.id} className="catalog-item">
                <div>
                  <strong>{entry.name}</strong> {v && <small className="muted">v{v.version}</small>}
                  <p className="muted tiny">{entry.description}</p>
                  <a className="tiny repo-link" href={entry.repo} target="_blank" rel="noreferrer">
                    {entry.author} · código <ExternalLink size={12} />
                  </a>
                </div>
                {!v ? (
                  <small className="muted">Requer outra versão do app</small>
                ) : rec && !outdated && rec.source === 'catalog' ? (
                  <small className="ok-text">Instalada</small>
                ) : (
                  <button
                    className="btn primary"
                    disabled={!!busy}
                    onClick={() =>
                      outdated
                        ? update(entry.id, entry.name)
                        : run(key, () => externals.installFromCatalog(entry, v), `${entry.name} instalada.`)
                    }
                  >
                    {busy === key ? (outdated ? 'Atualizando…' : 'Instalando…') : outdated ? 'Atualizar' : rec ? 'Instalar do catálogo' : 'Instalar'}
                  </button>
                )}
              </div>
            );
          })}
      </div>

      <div className="settings-card">
        <div className="status-row">
          <span>
            <strong>Desenvolvedor</strong>
            <small className="muted">Instale uma extensão em desenvolvimento pela URL do manifest.json.</small>
          </span>
          <button className="btn ghost" onClick={() => setDevOpen((v) => !v)} aria-expanded={devOpen}>
            <Wrench size={16} /> {devOpen ? 'Fechar' : 'Abrir'}
          </button>
        </div>
        {devOpen && (
          <>
            <label className="field">
              <span>URL do manifest.json</span>
              <input
                type="url"
                inputMode="url"
                placeholder="http://192.168.0.10:5174/manifest.json"
                value={devUrl}
                onChange={(e) => setDevUrl(e.target.value)}
              />
            </label>
            <p className="hint-line muted">
              Extensões instaladas por URL não passam pela verificação do catálogo. Instale só código em que você confia.
            </p>
            <button
              className="btn block"
              disabled={!devUrl.trim() || !!busy}
              onClick={() =>
                run('dev', async () => {
                  const r = await externals.installFromUrl(devUrl);
                  setMessage({ text: `${r.name} ${r.version} instalada (desenvolvimento).` });
                })
              }
            >
              {busy === 'dev' ? 'Instalando…' : 'Instalar da URL'}
            </button>
          </>
        )}
      </div>
    </>
  );
}
