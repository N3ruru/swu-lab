# Instruções do Workspace — SWU Lab

Antes de responder qualquer análise de deck, cálculo de probabilidade, revisão de curva ou comparação de estatísticas do Karabast / SWUStats neste repositório:

1. Leia e siga integralmente a metodologia definida em `skills/swu-deckbuilder.md`.
2. Sempre utilize os dados reais em `decks/<deck>/deck.json`, `decks/<deck>/rules.json` e os snapshots em `data/snapshots/` quando disponíveis.
3. Para qualquer cálculo hipergeométrico, de mulligan ou Monte Carlo, prefira executar `node scripts/analyze-curve.js <pasta-do-deck>` e `node scripts/diff-snapshots.js <snap-anterior> <snap-novo>` em vez de estimar de cabeça.
4. Responda em português do Brasil, de forma direta, técnica e orientada a números.
