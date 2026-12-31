import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createServices } from './app/services';
import { exposeSharedModules } from './extensions/external/shared';
import { App } from './ui/App';
import './styles/app.css';

// Extensões externas usam o React do app: precisa existir antes de carregá-las.
exposeSharedModules();
const services = createServices();
void services.externals.loadAll().then(() => services.updates.checkIfDue());
// No celular o app pode ficar dias aberto em segundo plano: procura também ao voltar.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void services.updates.checkIfDue();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App services={services} />
  </StrictMode>,
);
