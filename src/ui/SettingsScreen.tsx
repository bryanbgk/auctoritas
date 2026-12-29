import { ArrowLeft, BellRing, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import pkg from '../../package.json';
import { OFFSET_OPTIONS, offsetLabel } from '../core/deadline';
import type { User, UserSettings } from '../core/types';
import type { PermissionState } from '../notifications/NotificationScheduler';
import { useServices } from './App';
import { ExtensionBoundary, useContributions, useExtensionInfo } from './extensions';

interface Props {
  user: User;
  settings: UserSettings;
  onClose: () => void;
}

export function SettingsScreen({ user, settings, onClose }: Props) {
  const { auth, settings: repo, notifications, extensions } = useServices();
  const extInfo = useExtensionInfo();
  const { settingsSections } = useContributions();
  const [perm, setPerm] = useState<PermissionState>('unsupported');
  const [exact, setExact] = useState<PermissionState>('granted');
  const [testSent, setTestSent] = useState(false);
  const n = settings.notifications;

  useEffect(() => {
    notifications.permission().then(setPerm);
    if (notifications.supported) notifications.exactAlarms().then(setExact);
  }, [notifications]);

  const saveNotif = (patch: Partial<UserSettings['notifications']>) =>
    repo.save(user.id, { ...settings, notifications: { ...n, ...patch } });

  const offsets = [...OFFSET_OPTIONS];
  if (!offsets.some((o) => o.minutes === n.defaultOffsetMinutes))
    offsets.push({ minutes: n.defaultOffsetMinutes, label: offsetLabel(n.defaultOffsetMinutes) });

  return (
    <div className="settings">
      <header className="editor-head">
        <button className="icon-btn" aria-label="Voltar" onClick={onClose}>
          <ArrowLeft size={22} />
        </button>
        <h2 className="editor-heading visible">Configurações</h2>
        <span />
      </header>

      <div className="editor-body">
        <section className="ed-section">
          <h3>Notificações de prazo</h3>
          <div className="settings-card">
            <label className="switch-row">
              <span>
                <strong>Avisar quando o prazo estiver perto</strong>
                <small className="muted">Vale para todas as tarefas com data limite. Cada tarefa pode mudar ou desligar o aviso.</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={n.enabled}
                onChange={(e) => saveNotif({ enabled: e.target.checked })}
              />
            </label>

            <label className="field">
              <span>Antecedência padrão</span>
              <select
                value={n.defaultOffsetMinutes}
                disabled={!n.enabled}
                onChange={(e) => saveNotif({ defaultOffsetMinutes: Number(e.target.value) })}
              >
                {offsets.map((o) => (
                  <option key={o.minutes} value={o.minutes}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Tarefas sem horário: prazo às</span>
              <input
                type="time"
                value={n.allDayTime}
                disabled={!n.enabled}
                onChange={(e) => e.target.value && saveNotif({ allDayTime: e.target.value.slice(0, 5) })}
              />
              <small className="muted">
                Ex.: com 1 hora de antecedência e prazo às {n.allDayTime}, o aviso chega uma hora antes, no dia limite.
              </small>
            </label>
          </div>

          {notifications.supported ? (
            <div className="settings-card">
              <div className="status-row">
                <span>Permissão do Android</span>
                {perm === 'granted' ? (
                  <span className="ok">Permitida</span>
                ) : (
                  <button
                    className="btn ghost"
                    onClick={async () => setPerm(await notifications.requestPermission())}
                  >
                    {perm === 'denied' ? 'Negada — tentar de novo' : 'Permitir'}
                  </button>
                )}
              </div>
              {exact !== 'granted' && (
                <div className="status-row">
                  <span>
                    Horário exato
                    <small className="muted">Sem isso, o Android pode atrasar o aviso alguns minutos.</small>
                  </span>
                  <button
                    className="btn ghost"
                    onClick={async () => setExact(await notifications.openExactAlarmSettings())}
                  >
                    Ativar
                  </button>
                </div>
              )}
              <button
                className="btn block"
                onClick={async () => {
                  await notifications.sendTest();
                  setPerm(await notifications.permission());
                  setTestSent(true);
                }}
              >
                <BellRing size={18} /> Enviar notificação de teste
              </button>
              {testSent && <p className="muted tiny">Enviada — deve aparecer em 3 segundos.</p>}
            </div>
          ) : (
            <p className="hint-line muted">
              No navegador as notificações não são enviadas; elas funcionam no app instalado.
            </p>
          )}
        </section>

        <section className="ed-section">
          <h3>Extensões</h3>
          <div className="settings-card">
            {extInfo.map(({ extension: { manifest }, enabled, error }) => (
              <label key={manifest.id} className="switch-row">
                <span>
                  <strong>
                    {manifest.name} <small className="muted">v{manifest.version}</small>
                  </strong>
                  <small className="muted">{manifest.description}</small>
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
            ))}
          </div>
          {settingsSections.map(({ extensionId, item }) => {
            const ctx = extensions.contextFor(extensionId);
            return ctx ? (
              <div key={`${extensionId}:${item.id}`} className="settings-card">
                <strong>{item.title}</strong>
                <ExtensionBoundary extensionId={extensionId}>
                  <item.component ctx={ctx} />
                </ExtensionBoundary>
              </div>
            ) : null;
          })}
        </section>

        <section className="ed-section">
          <h3>Conta</h3>
          <div className="settings-card">
            <div className="status-row">
              <span>
                <strong>{user.displayName}</strong>
                <small className="muted">{user.email}</small>
              </span>
              <button className="btn ghost" onClick={() => auth.signOut()}>
                <LogOut size={18} /> Sair
              </button>
            </div>
            <p className="muted tiny">Por enquanto a conta e as tarefas ficam só neste aparelho.</p>
          </div>
        </section>

        <p className="muted tiny center">Auctoritas {pkg.version}</p>
      </div>
    </div>
  );
}
