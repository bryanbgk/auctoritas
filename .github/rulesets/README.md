# Proteção das branches

Regras (*rulesets*) da `main` e da `homolog`. **O GitHub não lê estes arquivos
sozinho**: o dono do repositório precisa importá-los uma vez, e de novo se
mudarem.

| Regra | `homolog` | `main` |
|---|---|---|
| Só entra por Pull Request | sim | sim |
| Check `test` verde (SDK, testes, typecheck e build) | sim | sim |
| Check `origem` verde (o PR vem da `homolog`) | não | sim |
| Check `apk` verde (o app Android compila) | não | sim |
| Tipo de merge | qualquer | só merge commit |
| Bloqueia force push e exclusão da branch | sim | sim |

A `main` só aceita merge commit porque squash ou rebase fariam a `homolog` e a
`main` divergirem a cada entrega.

## Aplicar

Só depois que os workflows `ci.yml`, `origem-pr.yml` e `android-apk.yml` desta
versão estiverem na `homolog`:
antes disso, os PRs ficariam esperando checks que não existem.

- **Pelo site**: Settings → Rules → Rulesets → New ruleset → Import a ruleset, um
  arquivo por vez.
- **Pelo terminal**, com a conta do dono:
  ```bash
  gh api repos/bryanbgk/auctoritas/rulesets --input .github/rulesets/homolog.json
  gh api repos/bryanbgk/auctoritas/rulesets --input .github/rulesets/main.json
  ```

Para conferir: `gh api repos/bryanbgk/auctoritas/rules/branches/main`.
