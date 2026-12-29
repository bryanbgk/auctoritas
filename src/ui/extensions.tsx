import { Component, useSyncExternalStore, type ReactNode } from 'react';
import type { ContributionsSnapshot, ExtensionInfo } from '../extensions/ExtensionHost';
import { useServices } from './App';

/** Contribuições atuais das extensões ligadas (re-renderiza quando mudam). */
export function useContributions(): ContributionsSnapshot {
  const { extensions } = useServices();
  return useSyncExternalStore(extensions.subscribe, extensions.getContributions);
}

export function useExtensionInfo(): ExtensionInfo[] {
  const { extensions } = useServices();
  return useSyncExternalStore(extensions.subscribe, extensions.getInfo);
}

/** Impede que o erro de uma extensão derrube a tela inteira. */
export class ExtensionBoundary extends Component<
  { extensionId: string; children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`[ext:${this.props.extensionId}] erro de renderização`, error);
  }

  render() {
    if (this.state.error)
      return (
        <p className="error tiny">
          A extensão “{this.props.extensionId}” falhou: {this.state.error.message}
        </p>
      );
    return this.props.children;
  }
}
