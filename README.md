# SWU Lab — Deckbuilding, Probabilidade e Telemetria no VS Code

Workspace pronto para analisar listas de **Star Wars: Unlimited**, rodar cálculos hipergeométricos / Monte Carlo e acompanhar a evolução de estatísticas do **Karabast / SWUStats** sem precisar usar `CLEAR STATS`.

## Estrutura do Projeto

- `skills/swu-deckbuilder.md`: Skill completa com a metodologia matemática (hipergeométrica, mulligan, rotas disjuntas, curva não linear e leitura de telemetria).
- `.github/copilot-instructions.md`, `CLAUDE.md` e `.clinerules`: Conectam automaticamente a skill ao agente de IA que você usar no VS Code.
- `decks/lando-blue/`: Sua lista fechada de **Lando Blue (v2 — 50+10)** + regras da curva `4-4-4`, *Owen Lars* e Vilania.
- `decks/krennic-sgc/`: Sua lista de **Director Krennic (Shield Generator Complex)** + simulação Monte Carlo de Turno 1 e Ramp condicional no Turno 2.
- `data/snapshots/`: Snapshots reais de **83 jogos (`v1`)** e **92 jogos (`v2`)** já prontos para testar o diff.
- `scripts/`: Scripts em Node.js puro (Node 18+, **zero dependências** para instalar).

## Como Usar (Out-of-the-Box)

Abra a pasta `swu-lab` no **VS Code** e execute no terminal integrado (ou via `Ctrl+Shift+P` -> `Tasks: Run Task`):

```bash
# 1. Rodar análise matemática do Lando Blue (v2)
npm run analyze:lando

# 2. Rodar simulação Monte Carlo do Director Krennic (T1 + Ramp T2)
npm run analyze:krennic

# 3. Ver o delta exato dos 9 jogos novos (v1 83g -> v2 92g)
npm run diff:lando
```

## Conectando com Karabast e SWUStats

1. Mantenha a integração nativa **Karabast -> SWUStats** ativa na sua conta.
2. Copie `.env.example` para `.env`.
3. Abra a página `STATS` do seu deck no SWUStats, pressione `F12` -> aba **Network** -> filtro **Fetch/XHR** e recarregue.
4. Copie a URL da requisição que devolve os dados das cartas (e o `Cookie`, se o deck estiver como `PRIVATE`) para o `.env`.
5. Rode `npm run fetch:stats` para gravar snapshots versionados em `data/snapshots/` e use `diff-snapshots.js` para medir apenas as partidas da nova versão.
