#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const WATCH_LEADERS = ['hemlock', 'lando', 'boba', 'bossk'];

const pct = (w, t) => (t > 0 ? `${((w / t) * 100).toFixed(1)}%` : '—');
const totalGamesOf = (snap) => (snap?.summary?.wins ?? 0) + (snap?.summary?.losses ?? 0);

function normalizeMatchups(raw) {
  const map = {};
  if (!raw) return map;

  if (Array.isArray(raw)) {
    for (const item of raw) {
      const key = item.leaderBase || item.matchup || item.leader || item.name || item.opponent;
      if (!key) continue;
      const wins = Number(item.wins ?? item.w ?? 0);
      const losses = Number(item.losses ?? item.l ?? 0);
      const games = Number(item.games ?? item.total ?? wins + losses);
      map[String(key).trim()] = { wins, losses, games };
    }
  } else if (typeof raw === 'object') {
    for (const [key, val] of Object.entries(raw)) {
      if (!val || typeof val !== 'object') continue;
      const wins = Number(val.wins ?? val.w ?? 0);
      const losses = Number(val.losses ?? val.l ?? 0);
      const games = Number(val.games ?? val.total ?? wins + losses);
      map[String(key).trim()] = { wins, losses, games };
    }
  }
  return map;
}

function resolveSnapshotPair(argOld, argNew) {
  if (argOld && argNew) return [argOld, argNew];

  const dir = path.join('data', 'snapshots');
  if (!fs.existsSync(dir)) {
    console.error('Pasta data/snapshots não encontrada.');
    process.exit(1);
  }

  const entries = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.tmp.json'))
    .map((f) => {
      const fullPath = path.join(dir, f);
      const stat = fs.statSync(fullPath);
      try {
        const data = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
        return {
          fullPath,
          mtimeMs: stat.mtimeMs,
          deck: data?.meta?.deck || 'default',
          games: totalGamesOf(data),
          hasMatchups: Object.keys(normalizeMatchups(data?.matchups)).length > 0,
        };
      } catch {
        return null;
      }
    })
    .filter((e) => e && e.games > 0);

  if (entries.length < 2) {
    console.error('É preciso ter pelo menos 2 snapshots em data/snapshots/ (ou informe os caminhos manualmente).');
    process.exit(1);
  }

  // Usa o deck do snapshot modificado mais recentemente
  entries.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const targetDeck = entries[0].deck;
  const sameDeck = entries.filter((e) => e.deck === targetDeck);

  // Deduplica por número de jogos (prioriza quem tem matchups e depois o mais recente)
  const byGames = new Map();
  for (const e of sameDeck) {
    const existing = byGames.get(e.games);
    if (
      !existing ||
      (e.hasMatchups && !existing.hasMatchups) ||
      (e.hasMatchups === existing.hasMatchups && e.mtimeMs > existing.mtimeMs)
    ) {
      byGames.set(e.games, e);
    }
  }

  const ordered = [...byGames.values()].sort((a, b) => a.games - b.games);
  if (ordered.length < 2) {
    console.error(`Nenhum jogo novo detectado para "${targetDeck}" (todos os snapshots têm ${ordered[0].games} jogos).`);
    process.exit(0);
  }

  const prev = ordered[ordered.length - 2];
  const curr = ordered[ordered.length - 1];
  return [prev.fullPath, curr.fullPath];
}

const [oldPath, newPath] = resolveSnapshotPair(process.argv[2], process.argv[3]);
const prev = JSON.parse(fs.readFileSync(oldPath, 'utf-8'));
const curr = JSON.parse(fs.readFileSync(newPath, 'utf-8'));

const prevGames = totalGamesOf(prev);
const currGames = totalGamesOf(curr);
const dWins = (curr.summary.wins ?? 0) - (prev.summary.wins ?? 0);
const dLosses = (curr.summary.losses ?? 0) - (prev.summary.losses ?? 0);
const dGames = dWins + dLosses;

const dFirstW = (curr.summary.winsGoingFirst ?? 0) - (prev.summary.winsGoingFirst ?? 0);
const dFirstG = (curr.summary.gamesGoingFirst ?? 0) - (prev.summary.gamesGoingFirst ?? 0);
const dSecondW = (curr.summary.winsGoingSecond ?? 0) - (prev.summary.winsGoingSecond ?? 0);
const dSecondG = (curr.summary.gamesGoingSecond ?? 0) - (prev.summary.gamesGoingSecond ?? 0);

console.log(`\n# Diff de Telemetria: ${path.basename(oldPath)} (${prevGames}g) -> ${path.basename(newPath)} (${currGames}g)`);
console.log(`- **Período analisado:** +${dGames} jogos (**${dWins}–${dLosses}**, ${pct(dWins, dGames)})`);
console.log(`- **Acumulado atual:** ${curr.summary.wins}–${curr.summary.losses} (${pct(curr.summary.wins, currGames)})`);
console.log(`- **Delta indo em 1º:** ${dFirstW}–${dFirstG - dFirstW} (${pct(dFirstW, dFirstG)}) | Acumulado: ${pct(curr.summary.winsGoingFirst, curr.summary.gamesGoingFirst)}`);
console.log(`- **Delta indo em 2º:** ${dSecondW}–${dSecondG - dSecondW} (${pct(dSecondW, dSecondG)}) | Acumulado: ${pct(curr.summary.winsGoingSecond, curr.summary.gamesGoingSecond)}`);
console.log(`- **Turnos médios (Vitória):** ${prev.summary.avgTurnsWin} -> ${curr.summary.avgTurnsWin}\n`);

// --- 1. TABELA DE CARTAS ---
console.log('## Evolução por Carta');
console.log('| Carta | Delta Play | Delta Draw | Delta Res | Acum. Play WR | Acum. Drawn WR |');
console.log('|---|---:|---:|---:|---:|---:|');

const allCards = Array.from(new Set([...Object.keys(prev.cards || {}), ...Object.keys(curr.cards || {})])).sort();

for (const name of allCards) {
  const a = prev.cards?.[name] || { drawn: 0, drawnW: 0, played: 0, playedW: 0, resourced: 0, resourcedW: 0 };
  const b = curr.cards?.[name];
  if (!b) continue;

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

// --- 2. TABELA DE MATCHUPS (LÍDER / BASE) ---
const prevM = normalizeMatchups(prev.matchups);
const currM = normalizeMatchups(curr.matchups);
const hasPrevM = Object.keys(prevM).length > 0;
const hasCurrM = Object.keys(currM).length > 0;

if (hasCurrM) {
  const allLeaders = Array.from(new Set([...Object.keys(prevM), ...Object.keys(currM)]));
  const rows = allLeaders.map((leader) => {
    const a = prevM[leader] || { wins: 0, losses: 0, games: 0 };
    const b = currM[leader] || { wins: 0, losses: 0, games: 0 };
    const dw = b.wins - a.wins;
    const dl = b.losses - a.losses;
    const dg = dw + dl;
    const isWatch = WATCH_LEADERS.some((k) => leader.toLowerCase().includes(k));
    return { leader, dw, dl, dg, w: b.wins, l: b.losses, g: b.games, isWatch };
  });

  if (hasPrevM) {
    const playedNow = rows.filter((r) => r.dg > 0).sort((a, b) => b.dg - a.dg || a.leader.localeCompare(b.leader));
    console.log('\n## Matchups Jogados no Período (Delta)');
    if (playedNow.length === 0) {
      console.log('Nenhuma alteração de matchup detectada entre os dois snapshots.');
    } else {
      console.log('| Líder / Base | Delta (V–D) | Acumulado | WR Total |');
      console.log('|---|---:|---:|---:|');
      for (const r of playedNow) {
        const tag = r.isWatch ? ' 🎯' : '';
        console.log(`| ${r.leader}${tag} | ${r.dw}–${r.dl} (${pct(r.dw, r.dg)}) | ${r.w}–${r.l} | ${pct(r.w, r.g)} |`);
      }
    }
  } else {
    console.log('\n> Nota: o snapshot anterior ainda não continha tabela de matchups. A partir do próximo snapshot pós-92g, o delta por líder passa a aparecer automaticamente.');
  }

  // Radar fixo: alvos do sideboard + qualquer matchup negativo com >=2 derrotas
  const critical = rows
    .filter((r) => r.g > 0 && (r.isWatch || (r.l >= 2 && r.w / r.g < 0.5)))
    .sort((a, b) => b.l - a.l || a.w / a.g - b.w / b.g);

  if (critical.length > 0) {
    console.log('\n## Radar de Matchups Críticos (Alvos do Sideboard)');
    console.log('| Líder / Base | Delta | Acumulado | WR Total |');
    console.log('|---|---:|---:|---:|');
    for (const r of critical) {
      const deltaStr = hasPrevM ? (r.dg > 0 ? `${r.dw}–${r.dl}` : '0') : '—';
      console.log(`| ${r.leader} | ${deltaStr} | ${r.w}–${r.l} | ${pct(r.w, r.g)} |`);
    }
  }
}

console.log('');