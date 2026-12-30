import type { Extension } from './api';
import adiar from './builtin/adiar';
import estatisticas from './builtin/estatisticas';
import financas from './builtin/financas';
import prioridade from './builtin/prioridade';

/**
 * Extensões incluídas no app. Para adicionar uma nova:
 *   1. crie src/extensions/builtin/<id>.ts(x) exportando `defineExtension({...})`
 *   2. importe e coloque na lista abaixo
 * Guia completo: docs/EXTENSOES.md
 */
export const BUILTIN_EXTENSIONS: Extension[] = [prioridade, adiar, estatisticas, financas];
