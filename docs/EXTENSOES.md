# Guia de extensões do Auctoritas (API v1)

Este arquivo basta para criar uma extensão sem ler o resto do projeto.
Leia do começo ao fim antes de começar.

---

## 1. O que é o Auctoritas e como funcionam as extensões

App mobile de tarefas (Android; iOS no futuro) feito com **Capacitor 9 +
React 19 + TypeScript + Vite**. Cada tarefa pode ser uma **nota** (texto) ou
uma **lista** (itens marcáveis), e tem data e horário limite, cor, tags,
fixação no topo e notificação de prazo. Os dados ficam no aparelho; a nuvem
(Firebase) vem depois, sem mudar esta API.

**Extensões** adicionam funções sem mexer no app: elas reagem a eventos,
guardam dados próprios em cada tarefa e colocam elementos na interface por
**pontos de contribuição**: selos no card, seções no editor, ações, painéis nas
configurações, cards na tela principal e telas inteiras (como o quadro Kanban).

### Três repositórios

| Repositório | Papel |
|---|---|
| [`auctoritas`](https://github.com/bryanbgk/auctoritas) | o app; carrega e roda as extensões; tem o `sdk/` |
| `auctoritas-ext-<nome>` (um por extensão, de qualquer dono) | o código de **uma** extensão e o build dela em `dist/` |
| [`auctoritas-extensions`](https://github.com/bryanbgk/auctoritas-extensions) | o **catálogo oficial**: lista, por código, das versões aprovadas |

### Como uma extensão chega ao celular

1. O autor compila a extensão. O build gera `dist/extension.js` (módulo ES),
   `dist/extension.css` e `dist/manifest.json`, que são commitados no
   repositório dela.
2. Para entrar no catálogo, um PR no `auctoritas-extensions` adiciona a versão
   com o **commit** (`ref`) e o **SHA-256** dos arquivos. O dono do catálogo
   revisa e aprova.
3. No app, em **Configurações → Extensões → Catálogo oficial**, o usuário toca
   em **Instalar**. O app baixa os arquivos daquele commit, **confere os
   hashes** e só então instala. O código fica salvo no aparelho e funciona
   offline.
4. Para desenvolver, há também **Configurações → Extensões → Desenvolvedor**:
   instalar pela URL de um `manifest.json` (ex.: o PC na mesma rede), sem
   verificação.

O app também tem extensões **internas** de exemplo (Prioridade, Adiar prazo,
Estatísticas), compiladas junto com ele em `src/extensions/builtin/`. Elas
usam a mesma API.

> **Segurança:** extensões rodam dentro do app, com acesso à API do `ctx`, do
> mesmo jeito que extensões do VS Code. Por isso o catálogo fixa o código pelo
> hash e só lista o que foi revisado. Não há isolamento (iframe/Worker) nesta
> versão.

---

## 2. Criar uma extensão nova

### 2.1 Começar o repositório

O jeito mais rápido é copiar o
[auctoritas-ext-kanban](https://github.com/bryanbgk/auctoritas-ext-kanban)
e apagar o que for do Kanban. Estrutura:

```
auctoritas-ext-<nome>/
  extension.json        manifesto: id, name, version, description, author, apiVersion
  package.json          scripts build/test/dev/release-info; dependências abaixo
  tsconfig.json         paths: { "auctoritas": ["./sdk/auctoritas.ts"] }
  vite.config.ts        export default auctoritasExtension({ root: import.meta.dirname })
  vitest.config.ts      alias auctoritas → sdk/auctoritas.ts (React de verdade nos testes)
  sdk/                  CÓPIA do sdk/ do app; não editar
  src/index.tsx         export default defineExtension({ manifest, activate })
  test/                 testes com sdk/testing.ts
  dist/                 build (commitado)
  scripts/dev.mjs, scripts/release-info.mjs
  CLAUDE.md, AGENTS.md, HISTORICO.md, README.md
  .github/workflows/ci.yml   testes + build + confere se dist/ está em dia
```

Dependências (use as mesmas versões do app):
- `dependencies`: `lucide-react`, se usar ícones;
- `devDependencies`: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`,
  `react`, `@types/react`, `@types/node`.

O `react` só serve para tipos e testes: no app, a extensão usa o React do
próprio app.

### 2.2 O SDK (`sdk/` do app, copiado para a extensão)

| Arquivo | Para quê |
|---|---|
| `sdk/auctoritas.ts` | tipos públicos e `defineExtension`. É **gerado** a partir do app (`npm run sdk`), então nunca difere da API real |
| `sdk/react.ts`, `sdk/jsx-runtime.ts` | trocam `react` pelo React do app no build (via `globalThis.__AUCTORITAS__`) |
| `sdk/vite.ts` | `auctoritasExtension()`: build em modo biblioteca, sem minificar (para revisão), gera `dist/manifest.json` e serve `dist/` com CORS no `npm run dev` |
| `sdk/testing.ts` | `createTestEnv()`: tarefas em memória, eventos e storage, para testar sem o app |

Na extensão, importe a API assim: `import { defineExtension } from 'auctoritas'`.

### 2.3 Esqueleto mínimo

`extension.json`:
```json
{
  "id": "minha-ext",
  "name": "Minha extensão",
  "version": "1.0.0",
  "description": "Uma frase dizendo o que faz.",
  "author": "seu-usuario",
  "apiVersion": 1,
  "repository": "https://github.com/seu-usuario/auctoritas-ext-minha-ext"
}
```

`src/index.tsx`:
```ts
import { defineExtension } from 'auctoritas';
import meta from '../extension.json';

export default defineExtension({
  manifest: { id: meta.id, name: meta.name, version: meta.version, description: meta.description, author: meta.author, apiVersion: 1 },
  activate(ctx) {
    ctx.contribute.cardBadge((task) => (task.title.includes('!') ? { label: 'Urgente', tone: 'danger' } : null));
  },
});
```

- `id`: minúsculas, números, `.` e `-`, de 2 a 64 caracteres. É a chave dos
  dados salvos (`task.ext[id]`): **nunca mude depois de publicar**.
- `enabledByDefault: false` no manifesto deixa a extensão desligada após
  instalar (padrão: ligada).

### 2.4 Ciclo de desenvolvimento

```bash
npm install
npm test        # testes com sdk/testing.ts
npm run dev     # recompila ao salvar e serve dist/ em :5174, mostrando a URL
```

No app (no celular ou em `npm run dev` do app no PC): **Configurações →
Extensões → Desenvolvedor**, cole `http://<ip-do-pc>:5174/manifest.json`,
toque em **Instalar da URL** e depois em **Recarregar** a cada mudança.

### 2.5 Publicar no catálogo

1. Na extensão (branch `feature/...` ou `fix/...`): suba a versão em
   `extension.json` e `package.json`, rode `npm run build`, commite o código e
   o `dist/` e abra o PR. O CI falha se o `dist/` não corresponder ao código.
2. Depois do merge, rode `npm run release-info` na `main` atualizada. Ele
   imprime o bloco de versão (commit + SHA-256).
3. No `auctoritas-extensions`, numa branch `feature/<id>`, adicione o bloco em
   `versions` (ou a entrada inteira, se for nova), rode
   `node scripts/validate.mjs` e abra o PR. Após o merge, a versão aparece no
   app sem precisar de build novo do app.

Quem já instalou a extensão recebe um aviso em até um dia, a partir do app 0.6.0,
e decide quando atualizar. O aviso mostra o campo `notes` de cada versão que a
pessoa pulou: escreva nele, em uma ou duas frases, o que muda para quem usa.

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
function Secao({ task, draft, data, setData }: EditorSectionProps) {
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
- `draft` = rascunho completo da tarefa (título, data limite etc. ainda não
  salvos). Use para pré-visualizações, como "próxima data". É somente leitura.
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
**Lista | <title>** no topo, e a escolha fica salva. Em telas largas (Fold
aberto), a tela ocupa a largura toda e o editor abre como gaveta à direita.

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

- `tasks`: tarefas **pendentes e concluídas**, já filtradas pela pesquisa e
  pela tag ativa, na ordenação escolhida. As abas Pendentes/Concluídas somem
  nas telas de extensão.
- `openTask(id)` abre o editor. `createTask(initial?)` abre o editor de uma
  tarefa nova com dados iniciais, inclusive `ext`.
- O componente recebe `ctx`, então pode alterar tarefas direto (ex.: mover um
  card com `ctx.tasks.setData`).
- Contêineres com rolagem horizontal precisam de `min-width: 0` (ou
  `grid-template-columns: minmax(0, 1fr)` no pai) para não estourar a tela.

### 5.6 `homeCard({ id, title, order?, component, panel? })`: card na tela principal

Desde o app 0.5.0. Aparece abaixo da pesquisa, na ordem de `order` (padrão 100,
menor vem primeiro). O app desenha a caixa e o título; o componente recebe
`{ ctx, openPanel, panelOpen }` e desenha o conteúdo.

```tsx
function Resumo({ openPanel }: HomeCardProps) {
  return <button className="btn" onClick={openPanel}>Ver detalhes</button>;
}
ctx.contribute.homeCard({
  id: 'resumo',
  title: 'Minha extensão',
  component: Resumo,
  panel: { title: 'Detalhes', component: Detalhes },
});
```

- O card fica acima das tarefas: mostre pouco por padrão e expanda só quando o
  usuário pedir.
- `panel` (opcional): `openPanel()` o abre no lugar do editor de tarefas, ao lado
  da lista em telas largas e em tela cheia nas estreitas. O app desenha o título
  e o botão de voltar; o componente recebe `{ ctx }`. `panelOpen` diz se ele está
  aberto.
- Card e painel podem estar visíveis juntos: use estado compartilhado (abaixo)
  para os dois mostrarem os mesmos dados.
- Apps anteriores à 0.5.0 não têm `homeCard`. Se a extensão depende dele, confira
  no `activate` e lance um erro claro, que aparece em Configurações → Extensões:
  `if (!ctx.contribute.homeCard) throw new Error('Atualize o Auctoritas para a versão 0.5.0 ou mais nova.')`.

### Estado compartilhado entre componentes

Os componentes recebem só props. Para compartilhar estado reativo (ex.: a
configuração das colunas) entre a tela, o editor e as configurações, crie um
*store* por `ctx`, carregado no `activate` e lido com `useSyncExternalStore`.
Veja `BoardStore`/`useBoard` em `src/board.ts` da extensão Kanban.

---

## 6. Interface: classes CSS disponíveis

Use as classes do app para manter o visual. Funcionam nos temas claro e
escuro e em todas as larguras de tela.

| Classe | Uso |
|---|---|
| `btn`, `btn primary`, `btn ghost`, `btn danger-solid` | botões (altura mínima de 44px) |
| `icon-btn`, `icon-btn on` | botão redondo só com ícone (use `aria-label`) |
| `ext-actions` | linha de botões |
| `due-row` | campos lado a lado, quando couberem |
| `segmented` + `button.active` | alternador de opções (ver `prioridade.tsx`) |
| `chip`, `chip tag`, `chip tag active` | pílulas |
| `field` (label > span + input/select) | campo com rótulo |
| `muted`, `tiny`, `error`, `hint-line` | texto secundário, pequeno, erro, dica |
| `settings-card` | caixa branca com borda (configurações) |
| `switch-row` + `input[type=checkbox][role=switch]` | linha com interruptor |

Variáveis CSS: `--primary`, `--surface`, `--surface-2`, `--text`, `--muted`,
`--border`, `--danger`, `--ok`, `--radius`. Não use cores fixas nem `position:
fixed`. Para áreas tocáveis, deixe no mínimo 44px.

Ícones: o app usa `lucide-react` (pode importar). Ele entra no pacote da
extensão. Para `CardBadge` e `TaskAction`, use `emoji`.

**CSS próprio**: importe um `.css` da extensão (ex.: `import './kanban.css'`).
O build gera `dist/extension.css`, que o app injeta ao carregar a extensão e
remove ao desinstalar. **Todas as classes devem começar com `.ext-<id>-`**
(ex.: `.ext-kanban-card`). Use as variáveis acima, e não estilize elementos
soltos (`button`, `input`) nem classes do app.

As classes de cor das tarefas (`c-red`, `c-blue`, …) definem `--card-bg`:
`className={t.color ? `c-${t.color}` : ''}` com
`background: var(--card-bg, var(--surface))`.

---

## 7. Regras

1. **Importe só de `auctoritas` (o SDK), `react`, `lucide-react` e dos
   arquivos da própria extensão** (inclusive o `.css` dela). Nada de
   `window.localStorage`, `fetch`, `@capacitor/*` ou módulos internos do app:
   use `ctx.storage` e `ctx.tasks`.
2. **Dados próprios só em `task.ext[manifest.id]`** (via `setData`) ou em
   `ctx.storage`. Não invente campos no núcleo.
3. **Dados JSON puros** (sem Date, Map, funções). Datas como string ISO.
4. **Não guarde a referência de `task`** para usar depois: busque de novo com
   `ctx.tasks.get(id)`.
5. **`id` estável**: ele é a chave dos dados salvos.
6. **Versão dos seus dados**: se o formato for mudar, guarde
   `{ v: 1, ... }` e migre ao ler.
7. Funções de `cardBadge` e `when` devem ser **puras e rápidas**.
8. Textos da interface em **português do Brasil**.
9. A API ainda não oferece rede. Se precisar, proponha a capacidade nova no
   `docs/HISTORICO.md` do app.
10. **`sdk/` não se edita na extensão.** Para atualizar, copie de novo do app.

---

## 8. Testes

Use Vitest com `sdk/testing.ts`, que imita o app: tarefas em memória com
validação básica, mescla de `ext`, eventos e storage.

```ts
import { expect, it } from 'vitest';
import { createTestEnv } from '../sdk/testing';
import minhaExt from '../src/index';

it('marca tarefas urgentes', async () => {
  const env = createTestEnv();
  const ctx = await env.activate(minhaExt);       // o mesmo ctx que a extensão recebe
  const t = await env.createTask({ title: 'Pagar conta!' });
  expect(env.badgesFor(t).map((b) => b.label)).toEqual(['Urgente']);

  await env.updateTask(t.id, { done: true });     // como o usuário faria (dispara eventos)
  await env.settle();                             // espera filas/promessas da extensão
  env.contributions.views;                        // e editorSections, settingsSections, homeCards, taskActions
});
```

---

## 9. Exemplos prontos (copie e adapte)

| Onde | Mostra |
|---|---|
| [auctoritas-ext-kanban](https://github.com/bryanbgk/auctoritas-ext-kanban) | extensão **externa** completa: `view` (quadro), `editorSection` com `draft`, `settingsSection`, `cardBadge`, eventos com fila, store reativo, CSS próprio, criação de tarefas (recorrência), testes e CI |
| [auctoritas-ext-financial-control](https://github.com/BrittosMonteiro/auctoritas-ext-financial-control) | extensão **externa** com `homeCard` + `panel`, estado compartilhado, formulário e `ctx.storage` |
| `src/extensions/builtin/prioridade.tsx` (app) | `editorSection` + `cardBadge` + dados em `task.ext` |
| `src/extensions/builtin/adiar.ts` (app) | `taskAction` com `when` + `ctx.tasks.update` |
| `src/extensions/builtin/estatisticas.tsx` (app) | `events.on` + `ctx.storage` + `settingsSection` |

---

## 10. Checklist antes de entregar

- [ ] Trabalhou numa branch `feature/...` ou `fix/...`, nunca na `main`, e abriu um Pull Request
- [ ] `id` único, em minúsculas; `apiVersion: 1`; descrição em uma frase; versão em `extension.json` e `package.json`
- [ ] Importa só de `auctoritas`, `react`, `lucide-react` e arquivos próprios; CSS com prefixo `.ext-<id>-`
- [ ] `npm test` e `npm run build` passam; `dist/` commitado
- [ ] Testou no app pelo modo Desenvolvedor, inclusive desligando e religando
- [ ] Entrada nova no `HISTORICO.md` da extensão
- [ ] Depois do merge: PR no `auctoritas-extensions` com o bloco do `npm run release-info`

---

## 11. Para quem mexe no app: manter o SDK

- A API pública fica em `src/extensions/api.ts`. Mudou a API? Rode
  `npm run sdk` para regenerar `sdk/auctoritas.ts`. O CI roda
  `npm run sdk:check` e falha se ele estiver desatualizado.
- Só **adições** são compatíveis na v1. Remover ou mudar algo exige
  `apiVersion: 2`, e as extensões e o catálogo precisam acompanhar.
- O formato do catálogo é lido em `src/extensions/external/catalog.ts`, e a
  instalação fica em `src/extensions/external/ExternalExtensions.ts`.
