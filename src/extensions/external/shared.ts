import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { EXTENSION_API_VERSION } from '../api';

/**
 * Módulos que o app compartilha com as extensões externas.
 *
 * As extensões não trazem React próprio: o SDK troca `react` e
 * `react/jsx-runtime` por "shims" que leem daqui. Assim todas usam a MESMA
 * instância do React do app (hooks funcionam e o pacote fica pequeno).
 */
export interface AuctoritasShared {
  apiVersion: number;
  React: typeof React;
  jsxRuntime: typeof jsxRuntime;
}

declare global {
  var __AUCTORITAS__: AuctoritasShared | undefined;
}

export function exposeSharedModules(): void {
  globalThis.__AUCTORITAS__ = { apiVersion: EXTENSION_API_VERSION, React, jsxRuntime };
}
