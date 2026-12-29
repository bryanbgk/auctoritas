# Guia de extensões do Auctoritas (API v1)

Este arquivo basta para criar uma extensão sem ler o resto do projeto.
Leia do começo ao fim antes de começar.

---

## 1. O que é o Auctoritas (resumo para quem chegou agora)

App mobile de tarefas (Android; iOS no futuro) feito com **Capacitor 9 +
React 19 + TypeScript + Vite**. Cada tarefa pode ser uma **nota** (texto) ou
uma **lista** (itens marcáveis), e tem data e horário limite, cor, tags,
fixação no topo e notificação de prazo. Hoje os dados ficam só no aparelho; a
nuvem (Firebase) vem depois, sem mudar esta API.

**Extensões** adicionam funções sem mexer no núcleo: elas reagem a eventos,
guardam dados próprios em cada tarefa e colocam elementos na interface por
**pontos de contribuição**: selos no card, seções no editor, ações, painéis nas
configurações e telas inteiras (como o quadro Kanban). O usuário liga e desliga cada uma em
**Configurações → Extensões**.

> **Estado atual (v1):** as extensões são **internas**, ou seja, compiladas
> junto com o app e registradas numa lista. A instalação de extensões externas
> (pacote .zip, rodando isolado) está planejada **com esta mesma API**, então
> uma extensão escrita hoje deve funcionar lá com mudanças mínimas, desde que
> siga as regras da seção 7.

---

## 2. Criar uma extensão em 4 passos

Antes de tudo, crie uma branch a partir da `main`: `feature/<id-da-extensao>`.
Ao terminar, envie a branch e abra um Pull Request para a `main`. Nunca
commite direto na `main`.

1. Crie `src/extensions/builtin/<id>.ts` (ou `.tsx`, se tiver interface).
2. Exporte `defineExtension({ manifest, activate })` como `default`.
3. Registre em `src/extensions/index.ts`:
   ```ts
   import minhaExt from './builtin/minha-ext';
   export const BUILTIN_EXTENSIONS: Extension[] = [prioridade, adiar, estatisticas, minhaExt];
   ```
4. Rode `npm test` e `npm run build`. Para ver no navegador: `npm run dev`.
   Escreva um teste em `test/` (veja a seção 8).

Esqueleto mínimo:

```ts
import { defineExtension } from '../api';

export default defineExtension({
  manifest: {
    id: 'minha-ext',             // minúsculas, números, '.' e '-'; 2 a 64 caracteres
    name: 'Minha extensão',
    version: '1.0.0',
    description: 'Uma frase dizendo o que faz.',
    apiVersion: 1,
    // enabledByDefault: false,  // padrão: true
  },
  activate(ctx) {
    ctx.contribute.cardBadge((task) => (task.title.includes('!') ? { label: 'Urgente', tone: 'danger' } : null));
  },
});
```

**Importe somente de `../api`** (e de `react`, se tiver interface). Não
importe nada de `src/core`, `src/data`, `src/ui` etc.: são detalhes internos
que podem mudar.

Uma extensão maior pode virar uma pasta, `src/extensions/builtin/<id>/`, com
`index.tsx` exportando a extensão e outros arquivos dela. Dentro da pasta,
importe a API com `../../api`. Exemplo: `builtin/kanban/`.

---

## 3. Modelo de dados (o que você recebe em `task`)

```ts
interface Task {
  id: string;                    // UUID
  ownerId: string;               // quem criou
  memberIds: string[];           // quem tem acesso (compartilhamento futuro)
  kind: 'note' | 'checklist';
  title: string;                 // obrigatório, até 200 caracteres
  description: string;           // texto da nota (até 5000)
  items: { id: string; text: string; done: boolean }[]; // itens da lista
  dueDate: string | null;        // 'YYYY-MM-DD' (data local, sem fuso)
  dueTime: string | null;        // 'HH:mm' (só existe se houver dueDate)
  done: boolean;
  pinned: boolean;
  color: 'red'|'orange'|'yellow'|'green'|'teal'|'blue'|'purple'|'pink'|'brown'|'gray' | null;
  tags: string[];                // sem '#'; comparar sem diferenciar maiúsculas
  notification: { mode: 'default' } | { mode: 'off' } | { mode: 'custom'; offsetMinutes: number };
  createdAt: string;             // ISO UTC
  updatedAt: string;             // ISO UTC
  deletedAt: string | null;      // excluídas nunca chegam às extensões
  ext: Record<string, unknown>;  // dados das extensões: ext[manifest.id]
  schemaVersion: number;
}
```

Trate `task` como **somente leitura**. Para alterar, use `ctx.tasks.update` ou
`ctx.tasks.setData`.

---

## 4. Referência do `ctx` (ExtensionContext)

| Membro | O que faz |
|---|---|
| `ctx.manifest` | o manifesto da sua extensão |
| `ctx.user` | `{ id, email, displayName, createdAt }` do usuário logado |
| `ctx.log(...)` | `console.log` com prefixo `[ext:<id>]` |
| `ctx.events.on(evento, fn)` | escuta eventos (tabela abaixo); devolve função para cancelar |
| `ctx.tasks.list()` | tarefas do usuário, sem as excluídas |
| `ctx.tasks.get(id)` | uma tarefa ou `null` |
| `ctx.tasks.create(input)` | cria uma tarefa: `{ title, description?, kind?, items?, dueDate?, dueTime?, color?, tags?, pinned?, notification?, ext? }` |
| `ctx.tasks.update(id, patch)` | altera campos do núcleo (mesmos campos de `create`, mais `done`) |
| `ctx.tasks.getData<T>(task)` | lê `task.ext[manifest.id]` |
| `ctx.tasks.setData<T>(id, data)` | grava `task.ext[manifest.id]`; `undefined` apaga; máximo de 20 KB em JSON |
| `ctx.storage.get(key, fallback)` / `set(key, v)` / `remove(key)` | chave/valor privado da extensão, por usuário (valores JSON) |
| `ctx.contribute.*` | pontos de contribuição (seção 5) |

Os dados que você grava são validados. Valores inválidos rejeitam a Promise
com um `ValidationError`: título vazio, data fora do formato, horário sem
data (ele é limpo), cor inexistente ou `ext` maior que 20 KB.

### Estado compartilhado entre componentes

Os componentes recebem só props, então, para compartilhar estado reativo
(ex.: a configuração das colunas) entre a tela, o editor e as configurações,
crie um *store* por `ctx`, carregado no `activate` e lido com
`useSyncExternalStore`. Veja `BoardStore`/`useBoard` em
`builtin/kanban/board.ts`.

### Eventos

| Evento | Payload | Quando |
|---|---|---|
| `task.created` | `{ task }` | tarefa criada (inclusive cópia) |
| `task.updated` | `{ task, previous }` | qualquer alteração (compare `previous` para saber o quê) |
| `task.deleted` | `{ task }` | tarefa excluída (exclusão lógica) |
| `auth.changed` | `{ user \| null }` | login/logout |

Cuidado com laços: se você chamar `update` dentro de `task.updated`, só faça
isso quando o valor realmente mudar.

---

## 5. Pontos de contribuição

Tudo que você registra pelo `ctx` é **removido automaticamente** quando a
extensão é desligada ou o usuário sai. Não é preciso desfazer nada à mão.

### 5.1 `cardBadge(fn)`: selo no card

```ts
ctx.contribute.cardBadge((task) => ({ label: 'Alta', tone: 'danger', emoji: '🔥' }));
```

- `fn(task)` devolve `CardBadge`, um array deles ou `null`.
- `tone`: `'neutral' | 'info' | 'success' | 'warning' | 'danger'`.
- `label` curto (até ~20 caracteres).
- Chamada a cada renderização: **síncrona e leve**, sem I/O. Leia só de `task`
  (por exemplo, com `ctx.tasks.getData(task)`).

### 5.2 `editorSection({ id, title, order?, component })`: seção no editor

Aparece no editor da tarefa depois de "Tags", na ordem de `order` (padrão
100, menor vem primeiro).

```tsx
function Secao({ task, data, setData }: EditorSectionProps) {
  return (
    <label className="field">
      <span>Texto livre</span>
      <input value={(data as string) ?? ''} onChange={(e) => setData(e.target.value || undefined)} />
    </label>
  );
}
ctx.contribute.editorSection({ id: 'nota', title: 'Observação', component: Secao });
```

- `data` = `task.ext[manifest.id]` **do rascunho**.
- `draft` = rascunho completo da tarefa, com título, data limite etc. ainda não
  salvos. Use para pré-visualizações (ex.: "próxima data"). É somente leitura.
- `setData(x)` altera o rascunho. O valor só é gravado quando o usuário toca
  em **Salvar**, e é descartado se ele fechar sem salvar. `undefined` remove.
- `task` é `null` em tarefa nova (ainda sem id).
- Um erro de renderização mostra uma mensagem só na sua seção.

### 5.3 `taskAction({ id, label, emoji?, when?, run })`: botão de ação

Aparece no editor de tarefas **já salvas**, na área "Ações". Depois de rodar,
o editor fecha e o rascunho é descartado.

```ts
ctx.contribute.taskAction({
  id: 'concluir-itens',
  label: 'Marcar todos os itens',
  emoji: '✅',
  when: (t) => t.kind === 'checklist' && t.items.some((i) => !i.done),
  run: (t) => ctx.tasks.update(t.id, { items: t.items.map((i) => ({ ...i, done: true })) }),
});
```

### 5.4 `settingsSection({ id, title, order?, component })`: painel nas configurações

Aparece em **Configurações → Extensões**, abaixo da lista de extensões. O
componente recebe `{ ctx }`.

```tsx
function Painel({ ctx }: SettingsSectionProps) {
  const [n, setN] = useState(0);
  useEffect(() => { ctx.storage.get('n', 0).then(setN); }, [ctx]);
  return <p>Total: {n}</p>;
}
ctx.contribute.settingsSection({ id: 'painel', title: 'Minha extensão', component: Painel });
```

### 5.5 `view({ id, title, emoji?, component })`: tela inteira

Uma visualização alternativa à lista principal, como um quadro, um calendário
ou um relatório. Quando existe pelo menos uma, aparece o seletor
**Lista | <title>** no topo, e a escolha do usuário fica salva. Em telas largas
(Fold aberto), a tela ocupa a largura toda e o editor abre como gaveta à
direita.

```tsx
function MinhaTela({ ctx, tasks, openTask, createTask }: ViewProps) {
  return (
    <ul>
      {tasks.map((t) => <li key={t.id} onClick={() => openTask(t.id)}>{t.title}</li>)}
      <button className="btn" onClick={() => createTask({ ext: { 'minha-ext': { origem: 'tela' } } })}>Nova</button>
    </ul>
  );
}
ctx.contribute.view({ id: 'tela', title: 'Minha tela', component: MinhaTela });
```

- `tasks`: tarefas do usuário **pendentes e concluídas**, já filtradas pela
  pesquisa e pela tag ativa, na ordenação escolhida. As abas
  Pendentes/Concluídas somem nas telas de extensão.
- `openTask(id)`: abre o editor.
- `createTask(initial?)`: abre o editor de uma tarefa nova com dados iniciais,
  inclusive `ext` (ex.: a coluna do Kanban onde o "+" foi tocado).
- O componente recebe `ctx`, então pode alterar tarefas direto (ex.: mover um
  card com `ctx.tasks.setData`).
- Use `grid-template-columns: minmax(0, 1fr)` ou `min-width: 0` em
  contêineres com rolagem horizontal, para não estourar a largura da tela.

---

## 6. Interface: classes CSS disponíveis

Use as classes do app para manter o visual. Funcionam nos temas claro e
escuro e em todas as larguras de tela.

| Classe | Uso |
|---|---|
| `btn`, `btn primary`, `btn ghost` | botões (altura mínima de 44px) |
| `segmented` + `button.active` | alternador de opções (ver `prioridade.tsx`) |
| `chip`, `chip tag`, `chip tag active` | pílulas |
| `field` (label > span + input/select) | campo com rótulo |
| `muted`, `tiny`, `error`, `hint-line` | texto secundário, pequeno, erro, dica |
| `settings-card` | caixa branca com borda (configurações) |
| `switch-row` + `input[type=checkbox][role=switch]` | linha com interruptor |

Variáveis CSS: `--primary`, `--surface`, `--surface-2`, `--text`, `--muted`,
`--border`, `--danger`, `--ok`, `--radius`. Não use cores fixas nem `position:
fixed`. Para áreas tocáveis, deixe no mínimo 44px.

Ícones: o app usa `lucide-react` (pode importar). Para `CardBadge` e
`TaskAction`, use `emoji`.

**CSS próprio**: a extensão pode importar um arquivo `.css` dela (ex.:
`import './kanban.css'`). Todas as classes desse arquivo devem começar com
`.ext-<id>-` (ex.: `.ext-kanban-card`), para não afetar o resto do app. Use as
variáveis CSS acima, e não estilize elementos soltos (`button`, `input`) nem
classes do app.

As classes de cor das tarefas (`c-red`, `c-blue`, …) definem `--card-bg`, e
podem ser usadas para pintar um card com a cor da tarefa:
`className={t.color ? `c-${t.color}` : ''}` com `background: var(--card-bg, var(--surface))`.

---

## 7. Regras (para funcionar hoje e nas extensões externas futuras)

1. **Só importe de `../api`, `react`, `lucide-react` e dos arquivos da própria
   extensão** (inclusive o `.css` dela). Nada de `window.localStorage`,
   `@capacitor/*` ou módulos internos: use `ctx.storage` e `ctx.tasks`.
2. **Dados próprios só em `task.ext[manifest.id]`** (via `setData`) ou em
   `ctx.storage`. Não invente campos no núcleo.
3. **Dados JSON puros** (sem Date, Map, funções). Datas como string ISO.
4. **Não guarde a referência de `task`** para usar depois: busque de novo com
   `ctx.tasks.get(id)`.
5. **`id` estável**: ele é a chave dos dados salvos. Trocar o id "perde" os dados.
6. **Versão dos seus dados**: se o formato for mudar, guarde
   `{ v: 1, ... }` e migre ao ler.
7. Funções de `cardBadge` e `when` devem ser **puras e rápidas**.
8. Textos da interface em **português do Brasil**.
9. Sem rede por enquanto: a API ainda não oferece `fetch`. Se precisar,
   proponha a capacidade nova no `docs/HISTORICO.md`.

---

## 8. Testes

Use Vitest com o host real e armazenamento em memória:

```ts
import { describe, expect, it } from 'vitest';
import { EventBus, type AppEvents } from '../src/core/events';
import { LocalTaskRepository } from '../src/data/local/LocalTaskRepository';
import { MemoryStore } from '../src/data/storage';
import { ExtensionHost } from '../src/extensions/ExtensionHost';
import minhaExt from '../src/extensions/builtin/minha-ext';

const user = { id: 'u1', email: 'a@b.co', displayName: 'A', createdAt: '' };

it('funciona', async () => {
  const store = new MemoryStore();
  const events = new EventBus<AppEvents>();
  const tasks = new LocalTaskRepository(store, events);
  const host = new ExtensionHost([minhaExt], { tasks, events, store });
  await host.start(user);

  const t = await tasks.create('u1', { title: 'Teste!' });
  expect(host.badgesFor(t).map((b) => b.label)).toEqual(['Urgente']);
  const ctx = host.contextFor('minha-ext')!;           // o mesmo ctx que a extensão recebeu
  const acoes = host.getContributions().taskActions;    // e editorSections, settingsSections
});
```

(Os testes podem importar módulos internos; a extensão, não.)

---

## 9. Exemplos prontos (copie e adapte)

| Arquivo | Mostra |
|---|---|
| `src/extensions/builtin/prioridade.tsx` | `editorSection` + `cardBadge` + dados em `task.ext` |
| `src/extensions/builtin/adiar.ts` | `taskAction` com `when` + `ctx.tasks.update` |
| `src/extensions/builtin/estatisticas.tsx` | `events.on` + `ctx.storage` + `settingsSection` |
| `src/extensions/builtin/kanban/` | extensão completa em pasta: `view` (quadro), `editorSection` usando `draft`, `settingsSection`, `cardBadge`, eventos com fila (evita processar duas vezes), estado reativo compartilhado entre componentes (`board.ts`), CSS próprio e criação de tarefas (recorrência) |

---

## 10. Checklist antes de entregar

- [ ] `id` único, em minúsculas; `apiVersion: 1`; descrição em uma frase
- [ ] registrada em `src/extensions/index.ts`
- [ ] importa só de `../api`, `react`, `lucide-react` e arquivos próprios; CSS com prefixo `.ext-<id>-`
- [ ] `npm test` e `npm run build` passam; há teste em `test/`
- [ ] funciona com a extensão desligada e religada (nada fica "pendurado")
- [ ] adicionou uma entrada em `docs/HISTORICO.md`
- [ ] trabalhou numa branch `feature/<nome-da-extensao>` (nunca na `main`) e abriu um Pull Request para a `main`
