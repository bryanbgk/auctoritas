# Instruções para agentes — Auctoritas

App mobile de tarefas modular (Capacitor 9 + React 19 + TypeScript + Vite).
Idioma do projeto e da interface: **português do Brasil**.

## Fluxo obrigatório: branch + Pull Request

**Nunca faça commit nem push direto na `main`.** Toda alteração segue:

1. Atualize a `main` local (`git fetch origin && git checkout main && git pull`).
2. Crie uma branch a partir da `main`, com um nome curto e descritivo, em
   minúsculas e com hífens:
   - `feature/xxxx` para funções novas (ex.: `feature/extensao-kanban`)
   - `fix/xxxx` para correções de erros e bugs (ex.: `fix/build-actions`)
3. Faça os commits na branch, incluindo a entrada no `docs/HISTORICO.md`.
4. Envie a branch (`git push -u origin <branch>`) e abra um **Pull Request
   para a `main`**, com um resumo do que foi pedido, do que mudou e de como
   testar.
5. **Só o usuário aprova e faz o merge.** O agente não faz merge na `main`,
   nem force push nela.
6. Se a `main` mudou enquanto o PR estava aberto, atualize a branch (rebase
   ou merge da `main`) e resolva conflitos na própria branch.

Se não for possível abrir o PR pela ferramenta disponível, envie a branch e
passe ao usuário o link de comparação:
`https://github.com/bryanbgk/auctoritas/compare/main...<branch>`.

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
merge de um PR (`.github/workflows/android-apk.yml`). Em cada PR, o workflow
`.github/workflows/ci.yml` roda os testes e o build para validar antes da
aprovação.

## Convenções

- As telas acessam dados só pelos contratos em `src/app/services.ts`
  (`useServices()`), nunca o armazenamento direto.
- Regras e validações de tarefa ficam em `src/data/TaskRepository.ts`, com testes em `test/`.
- Layout responsivo por largura: compacto < 600px; expandido ≥ 600px (Fold aberto).
- Não versionar `*.keystore`, `.env` nem `android/app/src/main/assets/public`.
