#!/usr/bin/env node
import fs from 'node:fs';

const [oldPath, newPath] = process.argv.slice(2);
if (!oldPath || !newPath) {
  console.error('Uso: node scripts/diff-snapshots.js <snapshot-anterior.json> <snapshot-novo.json>');
  process.exit(1);
}

const prev = JSON.parse(fs.readFileSync(oldPath, 'utf-8'));
const curr = JSON.parse(fs.readFileSync(newPath, 'utf-8'));

const pct = (w, t) => (t > 0 ? `${((w / t) * 100).toFixed(1)}%` : '—');

const dWins = curr.summary.wins - prev.summary.wins;
const dLosses = curr.summary.losses - prev.summary.losses;
const dGames = dWins + dLosses;

const dFirstW = curr.summary.winsGoingFirst - prev.summary.winsGoingFirst;
const dFirstG = curr.summary.gamesGoingFirst - prev.summary.gamesGoingFirst;
const dSecondW = curr.summary.winsGoingSecond - prev.summary.winsGoingSecond;
const dSecondG = curr.summary.gamesGoingSecond - prev.summary.gamesGoingSecond;

console.log(`\n# Diff de Telemetria: ${prev.meta.version} -> ${curr.meta.version}`);
console.log(`- **Período analisado:** +${dGames} jogos (**${dWins}–${dLosses}**, ${pct(dWins, dGames)})`);
console.log(`- **Acumulado atual:** ${curr.summary.wins}–${curr.summary.losses} (${pct(curr.summary.wins, curr.summary.wins + curr.summary.losses)})`);
console.log(`- **Delta indo em 1º:** ${dFirstW}–${dFirstG - dFirstW} (${pct(dFirstW, dFirstG)}) | Acumulado: ${pct(curr.summary.winsGoingFirst, curr.summary.gamesGoingFirst)}`);
console.log(`- **Delta indo em 2º:** ${dSecondW}–${dSecondG - dSecondW} (${pct(dSecondW, dSecondG)}) | Acumulado: ${pct(curr.summary.winsGoingSecond, curr.summary.gamesGoingSecond)}`);
console.log(`- **Turnos médios (Vitória):** ${prev.summary.avgTurnsWin} -> ${curr.summary.avgTurnsWin}\n`);

console.log('| Carta | Delta Play | Delta Draw | Delta Res | Acum. Play WR | Acum. Drawn WR |');
console.log('|---|---:|---:|---:|---:|---:|');

const allCards = Array.from(new Set([...Object.keys(prev.cards), ...Object.keys(curr.cards)])).sort();

for (const name of allCards) {
  const a = prev.cards[name] || { drawn: 0, drawnW: 0, played: 0, playedW: 0, resourced: 0, resourcedW: 0 };
  const b = curr.cards[name];
  if (!b) continue; // Carta removida do main deck no snapshot novo

  const dp = b.played - a.played;
  const dpw = b.playedW - a.playedW;
  const dd = b.drawn - a.drawn;
  const ddw = b.drawnW - a.drawnW;
  const dr = b.resourced - a.resourced;
  const drw = b.resourcedW - a.resourcedW;

  const pDelta = dp > 0 ? `${dpw}-${dp - dpw} (${pct(dpw, dp)})` : '0';
  const dDelta = dd > 0 ? `${ddw}-${dd - ddw} (${pct(ddw, dd)})` : '0';
  const rDelta = dr > 0 ? `${drw}-${dr - drw}` : '0';

  console.log(`| ${name} | ${pDelta} | ${dDelta} | ${rDelta} | ${pct(b.playedW, b.played)} | ${pct(b.drawnW, b.drawn)} |`);
}
console.log('');
