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

if (!url || url.includes('SEU_DECK_ID')) {
  console.error('Configure SWUSTATS_STATS_URL no arquivo .env (veja .env.example).');
  console.error('Dica: abra o painel STATS no SWUStats -> DevTools (F12) -> Network -> Fetch/XHR e copie a URL do endpoint.');
  process.exit(1);
}

const headers = { 'Accept': 'application/json' };
if (cookie) headers['Cookie'] = cookie;
if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

console.log(`Baixando estatísticas de: ${url}`);
const res = await fetch(url, { headers });
if (!res.ok) {
  console.error(`Erro HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}

const raw = await res.json();
const stamp = new Date().toISOString().slice(0, 10);
const outDir = path.join('data', 'snapshots');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `${slug}-raw-${stamp}.json`);
fs.writeFileSync(outFile, JSON.stringify(raw, null, 2), 'utf-8');

console.log(`Snapshot salvo em: ${outFile}`);
console.log('Próximo passo: peça ao agente do VS Code para normalizar o payload raw ou adaptar o parser deste script ao formato retornado pelo endpoint.');
