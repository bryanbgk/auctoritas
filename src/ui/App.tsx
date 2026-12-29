import { createContext, useContext, useEffect, useState } from 'react';
import type { Services } from '../app/services';
import type { User } from '../core/types';
import { AuthScreen } from './AuthScreen';
import { TasksScreen } from './TasksScreen';

const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const s = useContext(ServicesContext);
  if (!s) throw new Error('Services não configurados');
  return s;
}

export function App({ services }: { services: Services }) {
  // undefined = ainda restaurando a sessão
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    const off = services.auth.onChange(setUser);
    services.auth.init().then(setUser);
    return off;
  }, [services]);

  return (
    <ServicesContext.Provider value={services}>
      {user === undefined ? (
        <div className="splash" aria-busy="true">
          Auctoritas
        </div>
      ) : user ? (
        <TasksScreen user={user} />
      ) : (
        <AuthScreen />
      )}
    </ServicesContext.Provider>
  );
}
