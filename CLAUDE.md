# Instruções para agentes — Auctoritas

App mobile de tarefas modular (Capacitor 9 + React 19 + TypeScript + Vite).
Idioma do projeto e da interface: **português do Brasil**.

## Antes de começar

1. Leia `docs/HISTORICO.md`: tem o que já foi pedido, as decisões e as pendências.
2. Para **criar ou alterar extensões**, leia só `docs/EXTENSOES.md`: ele basta.
3. Para mudanças no núcleo, veja `docs/ARQUITETURA.md`.

## Ao terminar qualquer alteração

- **Adicione uma entrada no topo de `docs/HISTORICO.md`**, com solicitação,
  decisões, alterações e pendências, e atualize "Pendências e próximos passos".
- Se mudou a API de extensões (`src/extensions/api.ts`) ou os pontos de
  contribuição, **atualize `docs/EXTENSOES.md`** no mesmo commit.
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

O APK é gerado pelo GitHub Actions a cada push na `main`
(`.github/workflows/android-apk.yml`).

## Convenções

- As telas acessam dados só pelos contratos em `src/app/services.ts`
  (`useServices()`), nunca o armazenamento direto.
- Regras e validações de tarefa ficam em `src/data/TaskRepository.ts`, com testes em `test/`.
- Layout responsivo por largura: compacto < 600px; expandido ≥ 600px (Fold aberto).
- Não versionar `*.keystore`, `.env` nem `android/app/src/main/assets/public`.
