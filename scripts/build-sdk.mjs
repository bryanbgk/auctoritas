// Gera sdk/auctoritas.ts (tipos públicos para extensões externas) a partir do
// código do app, para o SDK nunca ficar diferente da API real.
//   node scripts/build-sdk.mjs          → grava o arquivo
//   node scripts/build-sdk.mjs --check  → falha se o arquivo estiver desatualizado
import { readFileSync, writeFileSync } from 'node:fs';

const types = readFileSync('src/core/types.ts', 'utf8');
const events = readFileSync('src/core/events.ts', 'utf8');
const api = readFileSync('src/extensions/api.ts', 'utf8');

const appEvents = events.match(/export interface AppEvents \{[\s\S]*?\n\}/)?.[0];
if (!appEvents) throw new Error('AppEvents não encontrado em src/core/events.ts');

const apiBody = api
  .replace(/^\/\*\*[\s\S]*?\*\/\n/, '') // comentário inicial
  .replace(/^import[\s\S]*?;\n/gm, '')
  .replace(/^export type \{[\s\S]*?\} from '[^']+';\n/gm, '')
  .replace(/^export type \{[^}]*\};\n/gm, '')
  .trim();

const out = `/**
 * SDK DE EXTENSÕES DO AUCTORITAS — tipos públicos e defineExtension.
 *
 * ARQUIVO GERADO por scripts/build-sdk.mjs no repositório do app
 * (github.com/bryanbgk/auctoritas). Não edite à mão: copie de lá.
 * Guia: docs/EXTENSOES.md do app.
 */
import type { ComponentType } from 'react';

// ------------------------------------------------------------------ modelo
${types.replace(/^\/\*\*[\s\S]*?\*\/\n/, '').trim()}

// ----------------------------------------------------------------- eventos
${appEvents}

// --------------------------------------------------------------------- API
${apiBody}
`;

const target = 'sdk/auctoritas.ts';
if (process.argv.includes('--check')) {
  const current = readFileSync(target, 'utf8');
  if (current !== out) {
    console.error(`${target} está desatualizado. Rode: node scripts/build-sdk.mjs`);
    process.exit(1);
  }
  console.log(`${target} em dia.`);
} else {
  writeFileSync(target, out);
  console.log(`${target} gerado.`);
}
