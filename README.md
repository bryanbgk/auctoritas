# Auctoritas

Plataforma mobile para tarefas do dia a dia, preparada para receber módulos
(extensões). Feita com **Capacitor 9 + React 19 + TypeScript + Vite**.

Versão atual (0.6): gerenciador de tarefas com login local e extensões.

- Cadastro e login com e-mail e senha (por enquanto, só no aparelho)
- Tarefas do tipo **nota** ou **lista** (itens marcáveis, estilo Google Keep)
- Data limite com **horário opcional**; data de criação guardada
- **Cores**, **tags** (com filtro), **fixar no topo** e **fazer uma cópia**
- **Notificações de prazo**: padrão geral nas configurações, e cada tarefa
  pode seguir o padrão, ter antecedência própria ou ficar sem aviso
- **Ordenação**: prazo e criação (padrão), criação, alteração ou título
- Pesquisa por título, descrição, itens e tags, com várias palavras ou tags ao
  mesmo tempo (ex.: `teste comida`)
- Layout responsivo: cards e editor lado a lado no Fold aberto e em tablets;
  editor em tela cheia no S24, no Fold fechado e em celulares comuns
- Tema claro/escuro automático; botão "voltar" do Android fecha o editor
- **Extensões**: ligue/desligue em Configurações → Extensões.
  - **Catálogo oficial**: instale extensões aprovadas, como o
    [Kanban e recorrência](https://github.com/bryanbgk/auctoritas-ext-kanban).
    O app confere o SHA-256 antes de instalar. A lista fica em
    [auctoritas-extensions](https://github.com/bryanbgk/auctoritas-extensions)
  - **Aviso de atualização**: um ponto no botão de configurações indica que há
    versão nova de uma extensão instalada
  - **Desenvolvedor**: instale uma extensão em desenvolvimento pela URL do
    `manifest.json`
  - Exemplos internos: Prioridade, Adiar prazo e Estatísticas

## Documentação

| Arquivo | Para quê |
|---|---|
| [docs/HISTORICO.md](docs/HISTORICO.md) | histórico de solicitações, decisões e alterações; pendências |
| [docs/EXTENSOES.md](docs/EXTENSOES.md) | tudo para criar e publicar uma extensão, sem ler o resto do projeto |
| [sdk/](sdk/) | SDK copiado para cada extensão (tipos, shims de React, build, testes) |
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | camadas, modelo de dados, plano da nuvem |
| [CLAUDE.md](CLAUDE.md) / [AGENTS.md](AGENTS.md) | instruções para agentes de IA |

## Rodar no computador

Precisa de **Node 24+**.

```bash
npm install
npm run dev      # abre em http://localhost:5173 (e na rede local, para o celular)
npm test         # testes da camada de dados e do login
```

No navegador, use o modo dispositivo do DevTools (Ctrl+Shift+M) para ver os
tamanhos do S24 (360×780) e do Fold 5 aberto (~840×700) e fechado (~344×880).

## Como contribuir (fluxo de branches)

- Crie uma branch a partir da `homolog`: `feature/xxxx` para funções novas ou
  `fix/xxxx` para correções.
- Abra um Pull Request para a `homolog`. O CI roda os testes e o build, e o merge
  só acontece com eles verdes e depois de aprovado.
- Para entregar, abra um Pull Request da `homolog` para a `main`. A `main` só
  recebe a `homolog`, com os testes verdes e o APK compilando.
- As regras das duas branches ficam em [.github/rulesets/](.github/rulesets/).
- Cada alteração registra uma entrada em `docs/HISTORICO.md`.

## Gerar o APK sem PC (GitHub Actions)

1. Crie um repositório no GitHub e envie este projeto para a branch `main`.
2. Configure a chave de assinatura (abaixo). Faça isso uma vez só.
3. A cada merge na `main`, a aba **Actions** compila o APK e publica um **Release**
   (`v0.4.<número>`), com o `.apk` anexado.
4. No celular, instale o **Obtainium**, adicione a URL do repositório e ele
   avisa e instala cada versão nova.

### Chave de assinatura

O Android só atualiza um app por cima se as duas versões forem assinadas
com a mesma chave. Por isso o workflow usa uma chave fixa guardada como segredo:

1. Gere a chave (ou use a que veio junto com este projeto):
   ```bash
   keytool -genkeypair -v -keystore debug.keystore -storepass android \
     -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 \
     -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
   base64 -w0 debug.keystore > debug-keystore-base64.txt
   ```
2. No GitHub: **Settings → Secrets and variables → Actions → New repository
   secret**, nome `DEBUG_KEYSTORE_BASE64`, valor = conteúdo do `.txt`.
3. Não envie o `.keystore` para o repositório (já está no `.gitignore`).

Essa chave serve para testes. Para publicar na Play Store, crie uma chave de
release separada.

## Compilar localmente (opcional)

Com Android Studio instalado:

```bash
npm run android:sync   # build web + copia para android/
npm run android:open   # abre no Android Studio (Run ▶ no celular ou emulador)
```

## iOS (futuro)

`npm install @capacitor/ios && npx cap add ios` — precisa de um Mac com Xcode
(ou um runner macOS no GitHub Actions) para compilar.
