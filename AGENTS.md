# AGENTS.md

As instruções para agentes estão em [CLAUDE.md](CLAUDE.md). Em resumo:

- Antes de começar, leia `docs/HISTORICO.md` (contexto, decisões, pendências).
- Para extensões, leia só `docs/EXTENSOES.md`.
- Toda alteração adiciona uma entrada no topo de `docs/HISTORICO.md`, no mesmo commit.
- Nunca commite direto na `main` ou na `homolog`: a partir da `homolog`, crie
  `feature/xxxx` (funções novas) ou `fix/xxxx` (correções), envie a branch e abra
  um Pull Request para a `homolog`. A `main` só recebe a `homolog`. Só o usuário
  aprova e faz o merge.
