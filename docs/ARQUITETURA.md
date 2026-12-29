# Arquitetura do Auctoritas

## Camadas

```
src/
  core/        tipos (Task, User), eventos, utilitários — sem dependência de UI nem de banco
  data/        TaskRepository (contrato) + implementações (local/, futuramente firebase/)
  auth/        AuthService (contrato) + LocalAuthService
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
| `title`, `description` | texto | |
| `dueDate` | `'YYYY-MM-DD'` ou null | data limite, sem fuso (evita "pular um dia") |
| `done` | booleano | concluída |
| `createdAt` | ISO UTC | data de criação (só aparece no detalhe) |
| `updatedAt` | ISO UTC | resolver conflitos na sincronização |
| `deletedAt` | ISO UTC ou null | exclusão lógica, para propagar entre aparelhos |
| `ext` | objeto | dados dos módulos, um campo por id de módulo |
| `schemaVersion` | número | migrações futuras |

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

## Módulos (próximas etapas)

O `EventBus` em `src/core/events.ts` já emite `task.created`, `task.updated`,
`task.deleted` e `auth.changed`. A API dos módulos vai expor esses eventos,
o `ext` de cada tarefa (escopo por módulo) e pontos de contribuição na UI.
