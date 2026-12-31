# Histórico do Auctoritas

Registro de **solicitações, decisões e alterações** do projeto, para dar
contexto a futuros chats e agentes. A entrada mais recente fica no topo.

**Regras para agentes:** toda alteração é feita numa branch nova
(`feature/xxxx` para funções, `fix/xxxx` para correções), entra na `homolog` por
Pull Request e chega à `main` por um PR da `homolog`, sempre aprovados pelo
usuário (detalhes em `CLAUDE.md`). Toda
alteração ganha uma entrada aqui, no mesmo commit. Registre o que foi pedido, as decisões e o motivo, o que mudou
(arquivos principais) e o que ficou pendente. Atualize também a seção
"Pendências e próximos passos".

---

## Visão do produto

- Plataforma mobile de tarefas do dia a dia, **modular**: extensões (estilo
  VS Code) que adicionam ou alteram funções e interagem entre si. No futuro,
  extensões de outros desenvolvedores.
- Aparelhos-alvo: Galaxy Z Fold 5 (fechado e aberto), Galaxy S24 e Android em
  geral; iOS depois.
- Fluxo de desenvolvimento: o código é feito com o Claude, o APK sai do GitHub
  Actions a cada push e é instalado no celular pelo Obtainium.

## Pendências e próximos passos

- [ ] **Nuvem**: Firebase Auth + Firestore (cache offline), com tarefas
      compartilhadas via `memberIds`. Plano em `docs/ARQUITETURA.md`.
- [ ] **Isolamento de extensões externas** (iframe ou Web Worker) e manifesto
      com permissões. Hoje elas rodam no app, protegidas pela revisão e pelo
      hash do catálogo.
- [ ] Fechar o PR antigo `feature/extensao-kanban` deste repositório: o
      Kanban agora vive em `auctoritas-ext-kanban`.
- [ ] **Importar as regras das branches** (`.github/rulesets/`): só o dono do
      repositório consegue. Sem isso, o CI avisa, mas não bloqueia o merge.
- [ ] Depois do merge do Kanban, atualizar o `ref` dele no catálogo para o
      commit da `main` do `auctoritas-ext-kanban`.
- [ ] Backup: exportar e importar um .zip com tarefas e configurações.
- [ ] Recuperar senha (depende da nuvem).
- [ ] Ícone do app e ícone pequeno das notificações (hoje usa o padrão).
- [ ] iOS: `@capacitor/ios` + build num runner macOS; atenção às regras da
      App Store sobre código baixado (diretrizes 2.5.2 e 4.7).
- [ ] Novos pontos de contribuição para extensões: modos de ordenação e
      filtros. Telas próprias já existem desde a 0.4.0.
- [ ] Testar notificações e o workflow do APK num aparelho real (ainda não
      foi feito). Confirmar que o build do Actions passa após a 0.3.1.

---

## 0.6.0 — 2026-12-31 · Aviso de atualização de extensões

**Solicitação**: avisar o usuário quando houver versão nova de uma extensão que
ele usa. Antes, só dava para saber abrindo o catálogo nas configurações.

**Decisões**
- O aviso fica no app, não em cada extensão: vale para todas, e o catálogo não
  aprova extensões que acessam a internet.
- Só avisa; quem atualiza é o usuário. Uma versão nova pode mudar o que ele vê.
- O app lê o catálogo no máximo uma vez por dia, ao abrir ou ao voltar do segundo
  plano, e só se houver extensão instalada por ele. Sem internet, mantém o último
  resultado e tenta de novo depois.
- Um ponto no botão de configurações indica que há atualização. Em Extensões,
  aparecem a versão, as novidades e o botão "Atualizar".
- As novidades são as `notes` de **todas** as versões que o usuário pulou, para
  ele não perder um aviso de uma versão intermediária.
- Ao atualizar, o app lê o catálogo de novo, para não instalar uma versão retirada
  depois do aviso.
- Extensões instaladas pela URL de desenvolvimento não recebem o aviso.

**Alterações**: `src/extensions/external/ExtensionUpdates.ts` (novo),
`catalog.ts`, `src/app/services.ts`, `src/main.tsx`,
`src/ui/ExtensionsManager.tsx`, `src/ui/TasksScreen.tsx`, `src/styles/app.css`,
`test/external.test.ts` e documentação.

---

## Processo — 2026-12-30 · Branch `homolog` antes da `main`

**Solicitação**: a `homolog` passa a reunir todas as funções novas, roda todos os
testes e só então pode ser integrada à `main`.

**Decisões**
- Fluxo: `feature/xxxx` ou `fix/xxxx` → `homolog` → `main`, sempre por PR.
- O CI, que só rodava em PRs para a `main`, roda também em PRs para a `homolog` e
  na `homolog` depois de cada merge, porque dois PRs verdes separados podem
  quebrar juntos.
- Novo check `origem`: recusa PRs para a `main` que não venham da `homolog`.
- O bloqueio do merge depende das regras do GitHub, versionadas em
  `.github/rulesets/`. Só o dono do repositório pode importá-las.
- Na `main`, só merge commit: com squash, as duas branches divergiriam a cada
  entrega.
- Novo check `apk` nos PRs para a `main`: usa o mesmo workflow da publicação, mas
  só compila, sem chave de assinatura nem Release. Assim, um erro no build
  Android aparece antes do merge. Não roda em PRs para a `homolog`, para não
  deixá-los mais lentos.
- O APK continua sendo publicado só a partir da `main`. O número da versão pode
  pular, porque as compilações dos PRs também contam. A versão do app não mudou.

**Alterações**: `.github/workflows/ci.yml`, `.github/workflows/origem-pr.yml`,
`.github/workflows/android-apk.yml`, `.github/rulesets/`, `CLAUDE.md`, `AGENTS.md` e `README.md`.

---

## 0.5.0 — 2026-12-30 · Cards de extensões na tela principal

**Solicitação**
- Levar o controle financeiro, feito como extensão interna no PR #4, para um
  repositório próprio
  ([auctoritas-ext-financial-control](https://github.com/BrittosMonteiro/auctoritas-ext-financial-control))
  e listá-lo no catálogo oficial.

**Decisões**
- Do PR #4 ficou no app só o que é genérico: o ponto de contribuição
  **`homeCard`** (card na tela principal) com **`panel`** opcional, que abre no
  lugar do editor. O código das finanças foi para o repositório da extensão.
- É uma adição compatível: a API continua na v1. Em apps anteriores à 0.5.0, a
  extensão avisa que é preciso atualizar.
- O card aparece também quando uma tela de extensão (ex.: Kanban) está ativa.

**Alterações**: `src/extensions/api.ts`, `src/extensions/ExtensionHost.ts`,
`src/ui/TasksScreen.tsx`, `src/styles/app.css`, `sdk/` (tipos e
`testing.ts`), `docs/EXTENSOES.md` e testes em `test/extensions.test.ts`.

---

## 0.4.0 — 2026-12-30 · Extensões externas, catálogo oficial e Kanban fora do app

**Solicitação**
- O Kanban não deve fazer parte do app: deve ser uma extensão **instalável**,
  com código num repositório próprio
  ([auctoritas-ext-kanban](https://github.com/bryanbgk/auctoritas-ext-kanban)).
- Uma **lista oficial** das extensões aprovadas pelo usuário, dele ou de
  terceiros, com o endereço do repositório de cada uma
  ([auctoritas-extensions](https://github.com/bryanbgk/auctoritas-extensions)).
- A lista é feita **por código**, nada cadastrável pelo app, e fica fora do
  repositório do app para não gerar build e versão nova a cada mudança.

**Decisões**
- Mantida a sugestão do usuário (repositório próprio para o catálogo), com um
  reforço: cada versão aprovada aponta para um **commit fixo** e guarda o
  **SHA-256** dos arquivos. O app só instala se o hash bater, então a
  aprovação vale para um código exato, mesmo que o autor mude o repositório
  depois.
- O app lê o catálogo em
  `https://raw.githubusercontent.com/bryanbgk/auctoritas-extensions/main/extensions.json`
  e baixa os arquivos de `raw.githubusercontent.com/<dono>/<repo>/<commit>/...`.
- Extensão externa = módulo ES (`dist/extension.js`) + CSS opcional, gerados
  pelo build da extensão e **commitados** no repositório dela. O app salva o
  código no aparelho (funciona offline) e carrega com `import()` de uma URL
  blob na abertura.
- O React é **compartilhado**: o app expõe `globalThis.__AUCTORITAS__` com
  React e o runtime JSX, e o SDK troca `react` por shims no build da extensão.
  Os hooks funcionam e o pacote fica pequeno (~38 KB).
- **SDK** em `sdk/`, copiado para cada extensão:
  - `auctoritas.ts` (tipos, **gerado** de `api.ts` por `npm run sdk` e
    conferido no CI);
  - shims de React;
  - `vite.ts` (build sem minificar, para facilitar a revisão);
  - `testing.ts` (ambiente de teste sem o app).
- **Modo desenvolvedor**: instalar pela URL de um `manifest.json` (ex.: PC na
  rede local) e "Recarregar", sem verificação de hash.
- `CapacitorHttp` ligado no Android, para baixar sem bloqueios de CORS ou
  conteúdo misto (http na rede local).
- Sem isolamento nesta versão: a extensão roda no app, como no VS Code. A
  proteção é a revisão mais o hash do catálogo.
- Da branch antiga `feature/extensao-kanban` foi aproveitado só o que é do
  app: o ponto de contribuição **`view`** (telas inteiras, com o seletor
  "Lista | …" e editor em gaveta nas telas largas), `EditorSectionProps.draft`
  e o editor com dados iniciais (`createTask(initial)`). O código do Kanban
  foi para o repositório dele.
- As telas de extensão usam a pesquisa por várias palavras da 0.3.2
  (`matchesTerms`).

**Alterações**
- Novos: `src/extensions/external/catalog.ts`, `ExternalExtensions.ts`,
  `shared.ts`, `src/ui/ExtensionsManager.tsx` (instaladas, catálogo,
  desenvolvedor), `sdk/`, `scripts/build-sdk.mjs` e `test/external.test.ts`.
- `ExtensionHost`: `add`/`remove` em tempo de execução e origem de cada
  extensão (`builtin`, `catalog`, `dev`).
- API: `contribute.view`, `ViewProps`, `ViewContribution` e
  `EditorSectionProps.draft`. `UserSettings.view` guarda a tela escolhida.
- `main.tsx` expõe os módulos compartilhados e carrega as instaladas.
- CI: `npm run sdk:check`.
- Docs: `docs/EXTENSOES.md` reescrito para extensões externas;
  `docs/ARQUITETURA.md`, `README.md` e `CLAUDE.md` atualizados.
- A conferência do SHA-256 usa `src/core/crypto.ts` (vindo do fix 0.3.3),
  então instalar do catálogo funciona também abrindo o app pelo IP da rede.
- Testado de ponta a ponta no navegador: instalação pelo modo desenvolvedor e
  pelo catálogo (download real do GitHub com conferência do hash), recorrência
  funcionando e extensão mantida após recarregar.

---

## 0.3.3 — 2026-12-30 · Login falhava ao abrir o app pelo IP da rede

**Solicitação**: rodando o app no PC e abrindo por `http://192.168.100.70:5173`,
"Criar conta" mostrava "Algo deu errado", com
`TypeError: Cannot read properties of undefined (reading 'importKey')`.

**Causa**: o navegador só oferece `crypto.subtle` (usado no hash da senha) e
`crypto.randomUUID` (ids das tarefas) em **contexto seguro**: `https` ou
`localhost`. Pelo IP da rede, em `http`, essas funções não existem. No APK
isso não acontece, porque o app roda em `https://localhost`.

**Decisões**
- Novo `src/core/crypto.ts`: usa o WebCrypto quando existe e, se não,
  SHA-256, HMAC e PBKDF2-SHA256 em JavaScript, com **o mesmo resultado**. Assim
  as senhas já cadastradas continuam valendo.
- UUID v4 com `crypto.getRandomValues`, que existe em qualquer contexto.
- Conferido nos testes contra o `node:crypto`, e no navegador abrindo pelo IP
  (contexto inseguro): cadastro em cerca de 0,5 s, tarefa criada e login de
  novo funcionando.

**Alterações**: `src/core/crypto.ts` (novo), `src/core/ids.ts`,
`src/auth/LocalAuthService.ts`, `test/crypto.test.ts`.

---

## 0.3.2 — 2026-12-30 · Pesquisa por mais de uma tag

**Solicitação** ([issue #1](https://github.com/bryanbgk/auctoritas/issues/1)):
pesquisar "teste comida" não encontrava a tarefa com as tags "teste" e
"comida".

**Causa**: a pesquisa procurava o texto digitado como uma frase única.

**Decisões**
- O texto é separado em palavras, e a tarefa precisa conter **todas** elas, em
  qualquer ordem e em qualquer campo (título, descrição, itens ou tags). Mais
  palavras restringem o resultado.
- O `#` antes da palavra é ignorado, porque os cards mostram as tags assim.
- Os botões de tag continuam selecionando uma por vez e se somam à pesquisa.

**Alterações**: `queryTerms` e `matchesTerms` em `src/ui/format.ts`, usados em
`src/ui/TasksScreen.tsx`; testes em `test/features.test.ts`.

---

## Processo — 2026-12-29 · Branches e Pull Requests obrigatórios

**Solicitação**
- Desfazer o commit da 0.4 (extensão Kanban) na `main` e deixá-lo na branch
  `feature/extensao-kanban`, criada pelo usuário.
- Daqui em diante, toda alteração em branch nova, entrando na `main` só por
  PR aprovado.
- Padrão de nomes: `feature/xxxx` para funções novas e `fix/xxxx` para
  correções de erros e bugs.
- Registrar o passo nos .md para os agentes seguirem.

**Decisões e alterações**
- `main` voltou para o commit da 0.3.1 (`9354a53`), com force push único,
  feito a pedido do usuário. A 0.4 está intacta em `feature/extensao-kanban`
  (`7735bcf`).
- Fluxo documentado em `CLAUDE.md` (seção "Fluxo obrigatório"), em
  `AGENTS.md`, no topo deste histórico, no `README.md` e no checklist de
  `docs/EXTENSOES.md`.
- Novo workflow `.github/workflows/ci.yml`: testes e build em todo PR para a
  `main`. O APK continua sendo gerado só após o merge.
- Esta mudança veio na branch `feature/fluxo-branches-pr`. Ordem de merge
  sugerida: primeiro esta, depois `feature/extensao-kanban`.

---

## 0.3.1 — 2026-12-29 · Correção do build no GitHub Actions

**Solicitação**: o Actions falhou com `Failed to find package 'tools'` no passo
`android-actions/setup-android@v3`.

**Causa e correção**: o Google não distribui mais o pacote `tools` do Android
SDK, e a v3 da action tenta instalá-lo por padrão. O workflow agora passa
`packages: 'platform-tools'`; o Gradle baixa a plataforma e as build-tools que
faltarem.

**Alterações**: `.github/workflows/android-apk.yml`.

---

## 0.3.0 — 2026-12-29 · Sistema de extensões v1 e documentação para agentes

**Solicitação**
- Criar um .md com o histórico de alterações e solicitações para futuros
  agentes, sempre atualizado.
- Criar um .md separado com tudo que é preciso para criar extensões sem
  analisar o projeto inteiro.
- Publicar o projeto num repositório novo no GitHub.

**Decisões**
- O guia de extensões só seria útil se existisse uma API real, então foi
  implementado o **sistema de extensões v1 (internas)**: extensões
  compiladas junto com o app, registradas em `src/extensions/index.ts`. A API
  foi desenhada para servir também às extensões externas futuras.
- Pontos de contribuição: selo no card, seção no editor, ação na tarefa e
  painel nas configurações. Dados por tarefa em `task.ext[id]` (até 20 KB) e
  armazenamento privado por extensão e por usuário.
- Erros isolados: uma extensão com falha não derruba o app nem as outras.
- O usuário liga e desliga cada extensão em Configurações → Extensões, e a
  escolha fica salva por usuário.
- `CLAUDE.md` e `AGENTS.md` na raiz apontam para este histórico e para o guia.

**Alterações**
- `src/extensions/api.ts`: API pública (tipos e `defineExtension`).
- `src/extensions/ExtensionHost.ts`: ciclo de vida, contexto e contribuições.
- `src/extensions/builtin/`: exemplos `prioridade`, `adiar` e `estatisticas`.
- `src/ui/extensions.tsx`: hooks e boundary de erro; integração em
  `TaskCard`, `TaskEditor` e `SettingsScreen`.
- `TaskPatch`/`NewTaskInput` aceitam `ext` (mesclado por id; `null` remove).
- Docs: `docs/EXTENSOES.md`, `docs/HISTORICO.md`, `CLAUDE.md`, `AGENTS.md`.
- Testes: `test/extensions.test.ts` (total de 28 testes).

**Repositório**: publicado em https://github.com/bryanbgk/auctoritas (branch
`main`, licença MIT do usuário mantida). O primeiro build do Actions depende do
segredo `DEBUG_KEYSTORE_BASE64` para que as atualizações instalem por cima.

---

## 0.2.0 — 2026-12-29 · Novo visual e funções de organização

**Solicitação** (o usuário pediu uma visão de "dev fullstack sênior com
UX/UI")
- Modelo visual melhor para usar e ver as tarefas.
- Horário opcional na tarefa.
- Tarefa do tipo lista, com itens marcáveis (como no Google Keep).
- Cores para destacar tarefas.
- Tags, com filtro por elas.
- Notificações: configuração geral e, por tarefa, opção de mudar ou desligar.
  O aviso indica que a tarefa está perto do prazo.
- Ordenação, sendo o padrão por data limite e data de criação.
- Fixar no topo (PIN).
- Copiar tarefa.

**Decisões**
- Visual em **cards estilo Keep**: pesquisa no topo, abas
  Pendentes/Concluídas, botão de ordenar, fileira de tags e seções "Fixadas" e
  "Outras". No Fold aberto, cards à esquerda e editor à direita; acima de
  1100px, várias colunas.
- Editor em **rascunho**: nada é gravado até "Salvar". Trocar Nota ⇄ Lista
  converte linhas em itens e itens em linhas.
- Horário só existe com data. Sem horário, o "prazo" para notificar é o
  horário configurável do dia limite (padrão 09:00).
- Notificações **locais** (`@capacitor/local-notifications`): reagendadas a
  cada mudança, até 60 (limite do iOS), e tocar no aviso abre a tarefa. Sem
  permissão de alarme exato, agenda como inexato em vez de abrir as
  configurações do Android a cada vez.
- Ordenação padrão "Prazo e criação": prazo mais próximo primeiro (sem prazo
  no fim) e, em caso de empate, a criada mais recentemente. Outros modos:
  criação (nova ou antiga), alteração e título. Concluídas sempre no fim.
- A cópia ganha "(cópia)" no título, novo id, nova data de criação, sem fixar
  e como pendente.
- Extra não pedido: pesquisa por título, descrição, itens e tags.
- Modelo de dados v2 com migração automática dos registros v1 ao ler.

**Alterações**
- `src/core/types.ts`: `kind`, `items`, `dueTime`, `pinned`, `color`, `tags`,
  `notification`, `UserSettings`.
- `src/data/TaskRepository.ts`: validações, `migrateTask`, `sortTasks(mode)`
  e `duplicate`.
- `src/data/SettingsRepository.ts` e `src/core/deadline.ts`.
- `src/notifications/NotificationScheduler.ts`.
- UI: `TaskCard`, `TaskEditor`, `ChecklistEditor`, `TagInput`, `ColorPicker`,
  `NotificationField`, `SettingsScreen` e o CSS reescrito.
- Workflow: versão do APK = major.minor do `package.json` + número da build.

---

## 0.1.0 — 2026-12-29 · Base do app

**Solicitação**
- Gerenciador de tarefas simples com login e senha, título, descrição, data
  limite e data de criação (pode ficar oculta).
- Armazenamento em nuvem e local, preparando sincronização e compartilhamento
  futuro. Sugestão do usuário: Firebase com MongoDB. A nuvem podia ficar fora
  do escopo, mas com o caminho preparado.

**Decisões**
- **Só Firebase (Auth + Firestore), sem MongoDB**: o Firestore já é NoSQL de
  documentos e tem cache offline e sincronização. Dois bancos seria
  redundante.
- Camadas com contratos (`TaskRepository`, `AuthService`) e implementações
  locais. Trocar pela nuvem é mudar só `src/app/services.ts`.
- Campos prontos para sincronizar: UUID gerado no aparelho, `updatedAt`,
  `deletedAt` (exclusão lógica), `memberIds` e `ext`.
- Login local com hash PBKDF2-SHA256 (temporário, até o Firebase Auth).
- Status "concluída" adicionado por necessidade de uso.
- APK via **GitHub Actions** com chave de assinatura fixa no segredo
  `DEBUG_KEYSTORE_BASE64`, para cada versão instalar por cima da anterior.
  Release publicado para o Obtainium.

**Alterações**: estrutura inicial (`src/core`, `src/data`, `src/auth`,
`src/ui`), `capacitor.config.ts`, projeto `android/`, workflow
`.github/workflows/android-apk.yml`, `firebase/firestore.rules` (rascunho) e
`docs/ARQUITETURA.md`.

---

## Antes do código — decisões de plataforma (2026-12-11)

- **Capacitor + TypeScript (web)** escolhido em vez de Kotlin nativo, Flutter
  ou React Native. Motivo: só código web pode ser carregado em tempo de
  execução sem recompilar o APK, o que viabiliza extensões instaláveis.
- **Mihon** (app de mangás em Kotlin, com extensões em APKs separados)
  avaliado como referência: bom para um contrato estreito ("fonte"), mas
  pesado para extensões amplas. Ideia aproveitada: contratos estreitos e bem
  definidos como pontos de contribuição.
- Extensões planejadas com manifesto, API do host com permissões, barramento
  de eventos, isolamento e instalação local por .zip, URL ou modo
  desenvolvedor, sem precisar de catálogo público.
- O app roda sozinho a partir do APK, sem Termux.
- Dados locais: SQLite e Filesystem quando o volume crescer. Hoje usa o plugin
  Preferences, atrás de uma interface.
- iOS: precisa de Mac ou runner macOS, conta de desenvolvedor para TestFlight
  e atenção às regras da Apple sobre código baixado.
- Responsividade por faixas de largura (compacto < 600px, expandido ≥ 600px),
  `safe-area` e `dvh`. O Fold não reinicia a tela ao abrir ou fechar.
