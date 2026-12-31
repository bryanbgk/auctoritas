# Instruções para agentes — Auctoritas

App mobile de tarefas modular (Capacitor 9 + React 19 + TypeScript + Vite).
Idioma do projeto e da interface: **português do Brasil**.

## Fluxo obrigatório: branch + Pull Request

`feature/xxxx` ou `fix/xxxx` → **`homolog`** → **`main`**

**Nunca faça commit nem push direto na `main` ou na `homolog`.** Toda alteração
segue:

1. Atualize a `homolog` local
   (`git fetch origin && git checkout homolog && git pull`).
2. Crie uma branch a partir da `homolog`, com um nome curto e descritivo, em
   minúsculas e com hífens:
   - `feature/xxxx` para funções novas (ex.: `feature/extensao-kanban`)
   - `fix/xxxx` para correções de erros e bugs (ex.: `fix/build-actions`)
3. Faça os commits na branch, incluindo a entrada no `docs/HISTORICO.md`.
4. Envie a branch (`git push -u origin <branch>`) e abra um **Pull Request
   para a `homolog`** (`gh pr create --base homolog`), com um resumo do que foi
   pedido, do que mudou e de como testar.
5. **Só o usuário aprova e faz o merge**, na `homolog` e na `main`. O agente não
   faz merge nem force push nelas.
6. Se a `homolog` mudou enquanto o PR estava aberto, atualize a branch (rebase
   ou merge da `homolog`) e resolva conflitos na própria branch.
7. Quando o usuário pedir uma entrega, abra o PR da `homolog` para a `main`. Ele
   só pode ser integrado com os testes verdes, o APK compilando (check `apk`) e
   com **merge commit** (sem squash). O check `origem` recusa PRs para a `main` vindos de outra branch.

As regras das duas branches ficam em `.github/rulesets/`.

Se não for possível abrir o PR pela ferramenta disponível, envie a branch e
passe ao usuário o link de comparação:
`https://github.com/bryanbgk/auctoritas/compare/homolog...<branch>`.

## Repositórios do projeto

- `auctoritas` (este): o app, o SDK (`sdk/`) e as extensões internas de exemplo.
- `auctoritas-ext-<nome>`: uma extensão externa por repositório (ex.:
  `auctoritas-ext-kanban`). **Funções novas que podem ser opcionais devem ser
  extensões externas**, não código do app.
- `auctoritas-extensions`: o catálogo oficial (`extensions.json`) que o app lê.
  Mudar a lista não exige build do app.

## Antes de começar

1. Leia `docs/HISTORICO.md`: tem o que já foi pedido, as decisões e as pendências.
2. Para **criar ou alterar extensões**, leia só `docs/EXTENSOES.md`: ele basta.
3. Para mudanças no núcleo, veja `docs/ARQUITETURA.md`.

## Ao terminar qualquer alteração

- **Adicione uma entrada no topo de `docs/HISTORICO.md`**, com solicitação,
  decisões, alterações e pendências, e atualize "Pendências e próximos passos".
- Se mudou a API de extensões (`src/extensions/api.ts`) ou os pontos de
  contribuição, **atualize `docs/EXTENSOES.md`** e rode **`npm run sdk`**
  (regenera `sdk/auctoritas.ts`) no mesmo commit. O CI confere.
- Se mudou funções visíveis, atualize a lista no `README.md`.
- Suba a versão em `package.json`: minor para funções novas, patch para correções.

## Comandos (Node 24+)

```bash
npm install
npm run dev        # app no navegador
npm test           # vitest
npm run build      # typecheck + build web
npx cap sync android
```

O APK é gerado pelo GitHub Actions a cada push na `main`, ou seja, depois do
merge da `homolog` (`.github/workflows/android-apk.yml`). O workflow
`.github/workflows/ci.yml` roda os testes e o build em cada PR para a `homolog`
ou a `main`, e na `homolog` depois de cada merge.

## Convenções

- As telas acessam dados só pelos contratos em `src/app/services.ts`
  (`useServices()`), nunca o armazenamento direto.
- Regras e validações de tarefa ficam em `src/data/TaskRepository.ts`, com testes em `test/`.
- Layout responsivo por largura: compacto < 600px; expandido ≥ 600px (Fold aberto).
- Não versionar `*.keystore`, `.env` nem `android/app/src/main/assets/public`.
