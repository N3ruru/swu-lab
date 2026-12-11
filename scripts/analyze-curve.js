#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

function comb(n, k) {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  let r = 1;
  const m = Math.min(k, n - k);
  for (let i = 1; i <= m; i++) {
    r = (r * (n - m + i)) / i;
  }
  return r;
}

function probAtLeast(N, K, n, kMin) {
  if (K < kMin) return 0;
  const total = comb(N, n);
  let sum = 0;
  const upper = Math.min(K, n);
  for (let k = kMin; k <= upper; k++) {
    sum += comb(K, k) * comb(N - K, n - k);
  }
  return sum / total;
}

function withMulligan(p) {
  return 1 - (1 - p) ** 2;
}

function topKConditionalHit(N, K, k = 5) {
  // Assume o tutor (que não possui a tag alvo) está na mão inicial de 6 cartas.
  // Calcula a probabilidade exata de achar >=1 carta com a tag no topo k das N-6 cartas restantes.
  const remDeck = N - 6;
  let totalProb = 0;
  const maxInHand = Math.min(K, 5);
  for (let j = 0; j <= maxInHand; j++) {
    const pHand = (comb(K, j) * comb(N - 1 - K, 5 - j)) / comb(N - 1, 5);
    const targetsLeft = K - j;
    const pMiss = remDeck - targetsLeft < k ? 0 : comb(remDeck - targetsLeft, k) / comb(remDeck, k);
    totalProb += pHand * (1 - pMiss);
  }
  return totalProb;
}

function countByTag(cards, tag) {
  return cards.reduce((acc, c) => acc + ((c.tags || []).includes(tag) ? c.count : 0), 0);
}

function simulateKrennic(cards, iterations = 300000) {
  const N = cards.reduce((acc, c) => acc + c.count, 0);
  const kijimi = countByTag(cards, 'kijimi');
  const krennic = countByTag(cards, 'krennic');
  const wd1 = countByTag(cards, 'wd_1');
  const van1 = countByTag(cards, 'vanilla_1');
  const lifetree = countByTag(cards, 'lifetree');
  const mercenary = countByTag(cards, 'mercenary');
  const other = N - (kijimi + krennic + wd1 + van1 + lifetree + mercenary);

  // Codificação numérica: 1=kijimi, 2=krennic, 3=wd1, 4=van1, 5=lifetree, 6=mercenary, 0=other
  const baseDeck = new Uint8Array(N);
  let idx = 0;
  const fill = (val, count) => { for (let i = 0; i < count; i++) baseDeck[idx++] = val; };
  fill(1, kijimi);
  fill(2, krennic);
  fill(3, wd1);
  fill(4, van1);
  fill(5, lifetree);
  fill(6, mercenary);
  fill(0, other);

  const deck = new Uint8Array(N);

  const drawPartialShuffle = (nCards) => {
    deck.set(baseDeck);
    for (let i = 0; i < nCards; i++) {
      const j = i + Math.floor(Math.random() * (N - i));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
  };

  const checkT1 = () => {
    let k = 0, kr = 0, w = 0, v = 0;
    for (let i = 0; i < 6; i++) {
      const c = deck[i];
      if (c === 1) k++;
      else if (c === 2) kr++;
      else if (c === 3) w++;
      else if (c === 4) v++;
    }
    return k >= 1 || w + v >= 2 || (kr >= 1 && w >= 1);
  };

  const hasRampIn8 = (t1Ok) => {
    let merc = false, lt = false;
    for (let i = 0; i < 8; i++) {
      if (deck[i] === 6) merc = true;
      else if (deck[i] === 5) lt = true;
    }
    return merc || (t1Ok && lt);
  };

  let t1Initial = 0;
  let t1Final = 0;
  let t2Ramp = 0;

  for (let it = 0; it < iterations; it++) {
    drawPartialShuffle(8);
    let ok = checkT1();
    if (ok) {
      t1Initial++;
      t1Final++;
      if (hasRampIn8(true)) t2Ramp++;
    } else {
      drawPartialShuffle(8);
      ok = checkT1();
      if (ok) t1Final++;
      if (hasRampIn8(ok)) t2Ramp++;
    }
  }

  return {
    t1Initial: (t1Initial / iterations) * 100,
    t1Final: (t1Final / iterations) * 100,
    t2Ramp: (t2Ramp / iterations) * 100
  };
}

const deckDir = process.argv[2] || 'decks/lando-blue';
const deckPath = path.join(deckDir, 'deck.json');
const rulesPath = path.join(deckDir, 'rules.json');

const deckData = JSON.parse(fs.readFileSync(deckPath, 'utf-8'));
const rulesData = JSON.parse(fs.readFileSync(rulesPath, 'utf-8'));

const mainCards = deckData.deck;
const N = mainCards.reduce((acc, c) => acc + c.count, 0);
const sideCount = (deckData.sideboard || []).reduce((acc, c) => acc + c.count, 0);

console.log(`\n# Análise Matemática — ${rulesData.deckName}`);
console.log(`Líder: ${deckData.leader.name} | Base: ${deckData.base.name}`);
console.log(`Main Deck: ${N} cartas | Sideboard: ${sideCount} cartas\n`);

// Curva por custo efetivo
const curve = {};
for (const c of mainCards) {
  const cost = c.effectiveCost ?? c.cost;
  curve[cost] = (curve[cost] || 0) + c.count;
}
console.log('## Distribuição de Curva (Custo Efetivo)');
for (const cost of Object.keys(curve).map(Number).sort((a, b) => a - b)) {
  const bar = '█'.repeat(curve[cost]);
  console.log(`Custo ${String(cost).padStart(2, ' ')}: ${String(curve[cost]).padStart(2, ' ')}  ${bar}`);
}

console.log('\n## Verificações de Consistência');
console.log('| Métrica | Pool (K) | Resultado | Pós-Mulligan |');
console.log('|---|---:|---:|---:|');

for (const check of rulesData.checks) {
  if (check.type === 'hypergeo') {
    const K = countByTag(mainCards, check.tag);
    const p = probAtLeast(N, K, check.cardsSeen, check.minHits);
    const pStr = `${(p * 100).toFixed(1)}%`;
    const mStr = check.mulligan ? `${(withMulligan(p) * 100).toFixed(1)}%` : '—';
    console.log(`| ${check.name} | ${K} | ${pStr} | ${mStr} |`);
  } else if (check.type === 'top_k_conditional') {
    const K = countByTag(mainCards, check.tag);
    const p = topKConditionalHit(N, K, check.k);
    console.log(`| ${check.name} | ${K} | ${(p * 100).toFixed(1)}% (whiff ${((1 - p) * 100).toFixed(1)}%) | — |`);
  } else if (check.type === 'monte_carlo_krennic') {
    const res = simulateKrennic(mainCards, check.iterations || 300000);
    console.log(`| ${check.name} — T1 (2 unidades) | — | ${res.t1Initial.toFixed(1)}% | **${res.t1Final.toFixed(1)}%** |`);
    console.log(`| ${check.name} — Ramp T2 (Mercenary ou Lifetree ativo) | — | — | **${res.t2Ramp.toFixed(1)}%** |`);
  }
}
console.log('');
