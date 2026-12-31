# Arquitetura do Auctoritas

## Camadas

```
src/
  core/        tipos (Task, User), eventos, utilitários — sem dependência de UI nem de banco
  data/        TaskRepository (contrato) + implementações (local/, futuramente firebase/)
  auth/        AuthService (contrato) + LocalAuthService
  notifications/ agendamento local dos avisos de prazo
  extensions/  API pública, host e extensões internas
  app/         services.ts — único lugar que escolhe as implementações
  ui/          telas React; só conhecem os contratos, nunca o banco
  styles/      CSS responsivo
```

As telas recebem `auth` e `tasks` pelo `useServices()`. Trocar o armazenamento
local pela nuvem é mudar `src/app/services.ts`, sem tocar nas telas.

## Modelo da tarefa

| Campo | Tipo | Para quê |
|---|---|---|
| `id` | UUID gerado no aparelho | funciona offline, não colide entre aparelhos |
| `ownerId` | id do usuário | quem criou |
| `memberIds` | lista de ids | compartilhamento futuro (já inclui o dono) |
| `kind` | `'note'` ou `'checklist'` | nota com descrição ou lista marcável |
| `title`, `description` | texto | |
| `items` | `{id, text, done}[]` | itens da lista |
| `dueDate` | `'YYYY-MM-DD'` ou null | data limite, sem fuso (evita "pular um dia") |
| `dueTime` | `'HH:mm'` ou null | horário limite opcional (só com data) |
| `done` | booleano | concluída |
| `pinned` | booleano | fixada no topo |
| `color` | nome da cor ou null | destaque visual |
| `tags` | texto[] | filtros; comparadas sem diferenciar maiúsculas |
| `notification` | `default` / `custom` (minutos) / `off` | aviso de prazo; `default` segue a configuração geral |
| `createdAt` | ISO UTC | data de criação (só aparece no detalhe) |
| `updatedAt` | ISO UTC | resolver conflitos na sincronização |
| `deletedAt` | ISO UTC ou null | exclusão lógica, para propagar entre aparelhos |
| `ext` | objeto | dados dos módulos, um campo por id de módulo |
| `schemaVersion` | número | versão do formato (atual: 2); registros antigos são migrados ao ler |

## Configurações do usuário

`UserSettings` (por conta): notificações (ligadas, antecedência padrão,
horário que conta como prazo para tarefas sem horário) e ordenação escolhida.
Ficam em `SettingsRepository`; na nuvem, num documento `/users/{uid}`.

## Notificações de prazo

`src/notifications/NotificationScheduler.ts` usa o plugin Local Notifications:
os avisos são agendados no próprio aparelho, sem servidor. A cada mudança em
tarefas ou configurações, cancela os pendentes e reagenda os próximos (até 60,
limite do iOS). Disparo = prazo − antecedência; sem horário, o prazo é o dia
limite no horário configurado (padrão 09:00). Tocar no aviso abre a tarefa.

## Nuvem: decisão recomendada

**Firebase Authentication + Cloud Firestore, sem MongoDB.**

- O Firestore já é um banco NoSQL de documentos: aceita campos diferentes por
  documento, então o `ext` dos módulos cabe sem mudar esquema. Somar MongoDB
  seria manter dois bancos para o mesmo papel.
- Sincronização: o SDK do Firestore tem cache offline (IndexedDB). O app grava
  local na hora, e o SDK envia quando houver rede e recebe mudanças de outros
  aparelhos em tempo real (`onSnapshot`), que encaixa no `subscribe()` do
  `TaskRepository`.
- Compartilhamento: consulta `where('memberIds', 'array-contains', uid)` e as
  regras em `firebase/firestore.rules` garantem que só membros leem/editam.
- Conflitos: o Firestore aplica "última escrita vence" por documento. Para
  tarefas simples isso basta; se um dia precisar de mais, dá para fazer merge
  por campo usando `updatedAt`.

### Passos para ligar a nuvem (próxima etapa)

1. Criar o projeto no console do Firebase, ativar Authentication (e-mail/senha)
   e Firestore.
2. `npm install firebase` e criar `src/firebase.ts` com a config do projeto.
3. Criar `src/auth/FirebaseAuthService.ts` implementando `AuthService`
   (`createUserWithEmailAndPassword`, `signInWithEmailAndPassword`,
   `onAuthStateChanged`).
4. Criar `src/data/firebase/FirestoreTaskRepository.ts` implementando
   `TaskRepository`, com `initializeFirestore(app, { localCache: persistentLocalCache() })`
   para o modo offline.
5. Trocar as implementações em `src/app/services.ts`.
6. Migração: no primeiro login na nuvem, enviar as tarefas locais
   (`tasks.v1`) trocando `ownerId`/`memberIds` pelo uid do Firebase.
7. Publicar `firebase/firestore.rules`.

## Extensões (v1)

- API pública: `src/extensions/api.ts` (guia completo em `docs/EXTENSOES.md`).
- `src/extensions/ExtensionHost.ts`: liga e desliga extensões por usuário,
  cria o `ctx` de cada uma, guarda as contribuições (selos, seções do editor,
  ações, painéis, cards na tela principal, telas) e isola erros. Aceita extensões adicionadas e
  removidas em tempo de execução.
- **Internas**: exemplos em `src/extensions/builtin/`, registrados em
  `src/extensions/index.ts`.
- **Externas**: `src/extensions/external/`.
  - `catalog.ts` lê o catálogo oficial (repositório `auctoritas-extensions`).
  - `ExternalExtensions.ts` baixa os arquivos do commit aprovado, confere o
    SHA-256, salva no aparelho e carrega com `import()` de uma URL blob.
    Também instala pela URL de um `manifest.json` (modo desenvolvedor).
  - `ExtensionUpdates.ts` lê o catálogo no máximo uma vez por dia e avisa quando
    há versão nova de uma extensão instalada. Quem atualiza é o usuário.
  - `shared.ts` expõe React e o runtime JSX em `globalThis.__AUCTORITAS__`
    para as extensões.
- **SDK** (`sdk/`): tipos gerados de `api.ts` (`npm run sdk`), shims de
  React, config do Vite e ambiente de teste. É copiado para cada extensão.
- Dados por tarefa em `task.ext[id]`, mesclados pelo repositório (`TaskPatch.ext`).
- Futuro: isolamento (iframe ou Worker) com a mesma API, via mensagens.
