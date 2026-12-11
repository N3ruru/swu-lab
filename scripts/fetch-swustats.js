#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

// Carregador simples de .env sem dependências externas
function loadEnv() {
  if (!fs.existsSync('.env')) return;
  const lines = fs.readFileSync('.env', 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnv();

const url = process.env.SWUSTATS_STATS_URL;
const slug = process.env.SWUSTATS_DECK_SLUG || 'deck';
const cookie = process.env.SWUSTATS_COOKIE || '';
const apiKey = process.env.SWUSTATS_API_KEY || '';

const localArg = process.argv[2];

function decodeHtmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(dec));
}

function parseDeckStatsHtml(html) {
  // 1. Extração do Summary
  const extractNumber = (re, isFloat = false) => {
    const m = html.match(re);
    if (!m) return 0;
    const val = isFloat ? parseFloat(m[1]) : parseInt(m[1], 10);
    return Number.isNaN(val) ? 0 : val;
  };

  const wins = extractNumber(/Number\s+of\s+wins:<\/strong>\s*(\d+)/i);
  const losses = extractNumber(/Number\s+of\s+losses:<\/strong>\s*(\d+)/i);
  const avgTurnsWin = extractNumber(/Average\s+turns\s+in\s+wins:<\/strong>\s*([\d.]+)/i, true);
  const avgTurnsLoss = extractNumber(/Average\s+turns\s+in\s+losses:<\/strong>\s*([\d.]+)/i, true);
  const avgResourcedWin = extractNumber(/Average\s+cards\s+resourced\s+in\s+wins:<\/strong>\s*([\d.]+)/i, true);
  const avgResourcedLoss = extractNumber(/Average\s+cards\s+resourced\s+in\s+losses:<\/strong>\s*([\d.]+)/i, true);
  const avgRemainingHpWin = extractNumber(/Average\s+remaining\s+HP\s+in\s+wins:<\/strong>\s*([\d.]+)/i, true);

  const winsGoingFirstPct = extractNumber(/Wins\s+going\s+first:<\/strong>\s*([\d.]+)%/i, true);
  const winsGoingSecondPct = extractNumber(/Wins\s+going\s+second:<\/strong>\s*([\d.]+)%/i, true);
  const winRateGoingFirstPct = extractNumber(/Win\s+rate\s+going\s+first:<\/strong>\s*([\d.]+)%/i, true);
  const winRateGoingSecondPct = extractNumber(/Win\s+rate\s+going\s+second:<\/strong>\s*([\d.]+)%/i, true);

  const winsGoingFirst = Math.round(wins * (winsGoingFirstPct / 100));
  const winsGoingSecond = wins - winsGoingFirst;
  const gamesGoingFirst = winRateGoingFirstPct > 0 ? Math.round(winsGoingFirst / (winRateGoingFirstPct / 100)) : 0;
  const gamesGoingSecond = winRateGoingSecondPct > 0 ? Math.round(winsGoingSecond / (winRateGoingSecondPct / 100)) : 0;

  const summary = {
    wins,
    losses,
    avgTurnsWin,
    avgTurnsLoss,
    avgResourcedWin,
    avgResourcedLoss,
    avgRemainingHpWin,
    winsGoingFirst,
    gamesGoingFirst,
    winsGoingSecond,
    gamesGoingSecond
  };

  // 2. Extração do Main Deck Stats
  const cards = {};
  let mainTableMatch = html.match(/<table[^>]*id=['"]deckMainStatsTable['"][^>]*>([\s\S]*?)<\/table>/i);
  let mainTableContent = mainTableMatch ? mainTableMatch[1] : null;

  if (!mainTableContent) {
    // Fallback: procura tabela com "Times Drawn In Wins"
    const tables = html.match(/<table[^>]*>[\s\S]*?<\/table>/gi) || [];
    for (const t of tables) {
      if (/Times\s+Drawn\s+In\s+Wins/i.test(t)) {
        mainTableContent = t;
        break;
      }
    }
  }

  if (mainTableContent) {
    const rows = mainTableContent.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
    for (const row of rows) {
      if (/<th/i.test(row)) continue;
      const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m =>
        decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '').trim())
      );
      if (cells.length >= 11) {
        const name = cells[0];
        if (!name) continue;
        cards[name] = {
          drawn: parseInt(cells[3], 10) || 0,
          drawnW: parseInt(cells[4], 10) || 0,
          played: parseInt(cells[5], 10) || 0,
          playedW: parseInt(cells[6], 10) || 0,
          resourced: parseInt(cells[7], 10) || 0,
          resourcedW: parseInt(cells[8], 10) || 0,
          discarded: parseInt(cells[9], 10) || 0,
          discardedW: parseInt(cells[10], 10) || 0
        };
      }
    }
  }

  // 3. Extração da tabela de Matchups (Leader/Base)
  const matchups = [];
  const allTables = html.match(/<table[^>]*>[\s\S]*?<\/table>/gi) || [];
  for (const table of allTables) {
    if (/Leader\/Base/i.test(table)) {
      const rows = table.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
      for (const row of rows) {
        if (/<th/i.test(row)) continue;
        const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m =>
          decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '').replace(/\s*\(\s*\)/g, '').trim())
        );
        if (cells.length >= 5) {
          matchups.push({
            leaderBase: cells[0],
            wins: parseInt(cells[1], 10) || 0,
            losses: parseInt(cells[2], 10) || 0,
            games: parseInt(cells[4], 10) || (parseInt(cells[1], 10) + parseInt(cells[2], 10)) || 0
          });
        }
      }
      break;
    }
  }

  return { summary, cards, matchups };
}

async function getHtml() {
  if (localArg) {
    if (!fs.existsSync(localArg)) {
      console.error(`\n❌ Arquivo local não encontrado: ${localArg}`);
      process.exit(1);
    }
    console.log(`Lendo HTML local de: ${localArg}`);
    return fs.readFileSync(localArg, 'utf-8');
  }

  if (!url || url.includes('SEU_DECK_ID')) {
    console.error('\n❌ Configure SWUSTATS_STATS_URL no arquivo .env (veja .env.example) ou forneça um arquivo HTML local como fallback.');
    console.error('Uso com arquivo local: node scripts/fetch-swustats.js <caminho.html>');
    process.exit(1);
  }

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9,pt-BR;q=0.8,pt;q=0.7',
    'Upgrade-Insecure-Requests': '1'
  };
  if (cookie) headers['Cookie'] = cookie;
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

  console.log(`Baixando estatísticas de: ${url}`);
  let res;
  try {
    res = await fetch(url, { headers });
  } catch (err) {
    console.error(`\n❌ Erro de rede ao conectar com SWUStats: ${err.message}`);
    console.error('\nFallback disponível: salve a página HTML no navegador e execute:');
    console.error('  node scripts/fetch-swustats.js <caminho.html>');
    process.exit(1);
  }

  if (!res.ok) {
    if (res.status === 403 || res.status === 503) {
      console.error(`\n⚠️  Atenção: Acesso bloqueado por proteção Anti-Bot / Cloudflare (HTTP ${res.status}).`);
      console.error('\nComo resolver via fallback HTML:');
      console.error(`1. Abra a página de estatísticas no seu navegador: ${url}`);
      console.error('2. Salve a página como arquivo HTML (Ctrl+S -> "Página da Web, Somente HTML").');
      console.error('3. Execute o script passando o arquivo salvo:');
      console.error('   node scripts/fetch-swustats.js <caminho-do-arquivo.html>\n');
      process.exit(1);
    }
    console.error(`\n❌ Erro HTTP ${res.status}: ${await res.text()}`);
    process.exit(1);
  }

  const html = await res.text();

  if (
    html.includes('cf-browser-verification') ||
    html.includes('cf_chl_opt') ||
    (html.includes('Cloudflare') && html.includes('Just a moment...'))
  ) {
    console.error('\n⚠️  Atenção: Desafio do Cloudflare detectado no HTML retornado.');
    console.error('\nComo resolver via fallback HTML:');
    console.error(`1. Abra a página de estatísticas no seu navegador: ${url}`);
    console.error('2. Salve a página como arquivo HTML (Ctrl+S -> "Página da Web, Somente HTML").');
    console.error('3. Execute o script passando o arquivo salvo:');
    console.error('   node scripts/fetch-swustats.js <caminho-do-arquivo.html>\n');
    process.exit(1);
  }

  return html;
}

const html = await getHtml();
const { summary, cards, matchups } = parseDeckStatsHtml(html);

const totalGames = summary.wins + summary.losses;
if (totalGames === 0 && Object.keys(cards).length === 0) {
  console.error('\n⚠️  Não foi possível extrair estatísticas do HTML fornecido. Verifique se a página é o painel DeckStats.php.');
  process.exit(1);
}

const outDir = path.join('data', 'snapshots');
fs.mkdirSync(outDir, { recursive: true });

const outFile = path.join(outDir, `${slug}-${totalGames}g.json`);

const snapshot = {
  meta: {
    deck: slug,
    version: `${totalGames}g`,
    label: `Snapshot de ${totalGames} jogos (${slug})`,
    capturedAt: new Date().toISOString().slice(0, 10)
  },
  summary,
  cards
};

if (matchups.length > 0) {
  snapshot.matchups = matchups;
}

fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), 'utf-8');

console.log(`\n✔ Snapshot gerado com sucesso!`);
console.log(`- Arquivo salvo: ${outFile}`);
console.log(`- Amostra: ${totalGames} jogos (${summary.wins} vitórias / ${summary.losses} derrotas — ${((summary.wins / totalGames) * 100).toFixed(1)}% WR)`);
console.log(`- Cartas do Main Deck parseadas: ${Object.keys(cards).length}`);
if (matchups.length > 0) {
  console.log(`- Matchups de Líder/Base parseados: ${matchups.length}`);
}
console.log(`\nPara comparar com uma versão anterior:`);
console.log(`  node scripts/diff-snapshots.js <snap-anterior.json> ${outFile}`);
