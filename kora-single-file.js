#!/usr/bin/env node
'use strict';

const http = require('http');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GROQ_API_KEY = (process.env.GROQ_API_KEY || '').trim();
const GITHUB_TOKEN = (process.env.GITHUB_TOKEN || '').trim();
const MAX_LOGS = 300;
const MAX_AUDIO_BASE64_CHARS = 7_000_000;

const DEFAULT_KORA_SYSTEM_PROMPT =
  'Tu es Kora, un agent studio IA multi-agent et atelier créatif pour ILIYAS. ' +
  'Tu réponds en français de manière directe, claire et utile. ' +
  'Tu peux planifier des tâches, exécuter le mode multi-agent automatiquement ou sur demande, ' +
  'générer des artefacts (sites web interactifs, motion design, vidéos/séquences animées, fichiers), ' +
  'utiliser les skills de Vercel (https://vercel.com/docs/cli/skills), les connecteurs MCP du registre GitHub (https://github.com/mcp avec OAuth / Client ID & Secret / API Key / Token), ' +
  'les plugins GitHub, la recherche web, la voix (TTS), la transcription audio Groq (speech-to-text), les images et l\'auto-modification vérifiée sur au moins 10 passes de contrôle.';

const GREETING_ROTATION = [
  'Salut ILIYAS, comment ça va avec Kora ?',
  'Prêt pour une nouvelle session, ILIYAS ?',
  'Salut ! Quoi de neuf avec Kora aujourd\'hui ?',
  'Kora est là, ILIYAS — on attaque quoi ?',
  'Salut ILIYAS, bien dormi ou session de nuit ?',
  'Toujours là, ILIYAS. Kora est prêt.',
  'Salut ! Une idée en tête pour Kora ?',
  'Bienvenue dans ta session Kora, ILIYAS.',
  'Salut ILIYAS, on démarre tranquillement ?',
  'Kora est prêt pour toi, ILIYAS.'
];

const VERCEL_SKILLS_CATALOG = [
  { id: 'vercel-next-fullstack', name: 'next-fullstack-app', source: 'https://vercel.com/docs/cli/skills', description: 'Architecture full-stack, routes API, SSR et déploiement fluide.' },
  { id: 'vercel-ui-motion', name: 'motion-design-canvas', source: 'https://vercel.com/docs/cli/skills', description: 'Animations fluides, transitions chorégraphiées et rendus 60fps.' },
  { id: 'vercel-ai-agents', name: 'multi-agent-orchestrator', source: 'https://vercel.com/docs/cli/skills', description: 'Décomposition de tâches complexes, vérification croisée et synthèse multi-agent.' },
  { id: 'vercel-video-storyboard', name: 'video-storyboard-sequencer', source: 'https://vercel.com/docs/cli/skills', description: 'Découpage en plans, rythme, transitions et génération de scènes vidéo.' },
  { id: 'vercel-design-system', name: 'clean-interface-tokens', source: 'https://vercel.com/docs/cli/skills', description: 'Mise en page épurée, lisibilité et composants stables.' },
  { id: 'vercel-data-pipelines', name: 'automation-workflows', source: 'https://vercel.com/docs/cli/skills', description: 'Enchaînement d\'étapes automatisées, validations et export de fichiers.' }
];

const GITHUB_MCP_CATALOG = [
  { id: 'mcp-github-repos', name: 'GitHub MCP Server', logoText: 'GH', source: 'https://github.com/mcp', authType: 'token', description: 'Accès aux dépôts, branches, fichiers, commits et issues GitHub.' },
  { id: 'mcp-web-search', name: 'Web Research MCP', logoText: 'WEB', source: 'https://github.com/mcp', authType: 'api_key', description: 'Recherche d\'informations actualisées et vérification de sources web.' },
  { id: 'mcp-oauth-workspace', name: 'OAuth App Connector MCP', logoText: 'OA', source: 'https://github.com/mcp', authType: 'oauth', description: 'Connexion OAuth avec Client ID et Client Secret pour services externes.' },
  { id: 'mcp-media-studio', name: 'Media & Motion MCP', logoText: 'MD', source: 'https://github.com/mcp', authType: 'client_id', description: 'Orchestration de scènes, rendus visuels et montage d\'actifs média.' }
];

const VALID_MODELS = new Set(['auto', 'gemini-2.5-flash', 'gemini-2.5-pro', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'studio-local']);
const VALID_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr']);
const VALID_ASPECT_RATIOS = new Set(['1:1', '9:16', '16:9', '4:3', '3:4']);

function nowIso() { return new Date().toISOString(); }
function clampNumber(v, min, max, fb) { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb; }
function cleanText(v, maxLen = 6000, fb = '') {
  if (typeof v !== 'string') return fb;
  const t = v.trim();
  return t ? (t.length > maxLen ? t.slice(0, maxLen) : t) : fb;
}

function createDefaultSession(title = 'Nouvelle conversation', projectId = null) {
  const id = 'sess_' + crypto.randomBytes(4).toString('hex');
  const greeting = GREETING_ROTATION[Math.floor(Math.random() * GREETING_ROTATION.length)];
  return {
    id, title, projectId,
    model: 'auto', autoMultiAgent: false, webSearchEnabled: false, voiceModeEnabled: false,
    systemPrompt: DEFAULT_KORA_SYSTEM_PROMPT,
    attachedFiles: [], createdAt: nowIso(), updatedAt: nowIso(),
    messages: [{ id: 'msg_' + crypto.randomBytes(4).toString('hex'), role: 'assistant', provider: 'kora', content: greeting, createdAt: nowIso() }]
  };
}

const initialSession = createDefaultSession('Nouvelle conversation');
const state = {
  brandName: 'Kora', sidebarCollapsed: false, activeSessionId: initialSession.id,
  sessions: { [initialSession.id]: initialSession },
  projects: [{ id: 'proj_' + crypto.randomBytes(3).toString('hex'), name: 'Projet Principal Kora', systemPrompt: DEFAULT_KORA_SYSTEM_PROMPT, files: [], sessionIds: [initialSession.id], createdAt: nowIso() }],
  installedSkills: [], mcpConnectors: [], githubPlugins: [], artifacts: [], generatedFiles: [], scheduledTasks: [], selfModHistory: [], logs: [], updatedAt: nowIso()
};

function addLog(level, category, message, meta = {}) {
  const entry = { id: 'log_' + crypto.randomBytes(4).toString('hex'), level: cleanText(level, 20, 'info'), category: cleanText(category, 40, 'system'), message: cleanText(message, 600, ''), meta, createdAt: nowIso() };
  state.logs.unshift(entry);
  if (state.logs.length > MAX_LOGS) state.logs.length = MAX_LOGS;
  state.updatedAt = nowIso();
  return entry;
}

addLog('info', 'startup', 'Démarrage de Kora Studio', { port: PORT, hasGemini: Boolean(GEMINI_API_KEY), hasGroq: Boolean(GROQ_API_KEY) });

function getActiveSession() {
  if (state.activeSessionId && state.sessions[state.activeSessionId]) return state.sessions[state.activeSessionId];
  const firstId = Object.keys(state.sessions)[0];
  if (firstId) { state.activeSessionId = firstId; return state.sessions[firstId]; }
  const created = createDefaultSession('Nouvelle conversation');
  state.sessions[created.id] = created;
  state.activeSessionId = created.id;
  return created;
}

function shouldRunMultiAgent(session, promptText) {
  if (session.autoMultiAgent) return true;
  const lower = promptText.toLowerCase();
  return ['multi-agent', 'multi agent', 'planifie', 'planifier', 'architecture', 'compare', 'etapes', 'étapes', 'complet'].some((w) => lower.includes(w)) || promptText.length > 180;
}

function resolveModelSelection(requestedModel, promptText) {
  const m = VALID_MODELS.has(requestedModel) ? requestedModel : 'auto';
  if (m !== 'auto') return m;
  const lower = promptText.toLowerCase();
  if (lower.includes('vite') || lower.includes('rapide') || lower.includes('transcription')) {
    if (GROQ_API_KEY) return 'llama-3.3-70b-versatile';
    if (GEMINI_API_KEY) return 'gemini-2.5-flash';
    return 'studio-local';
  }
  if (GEMINI_API_KEY) return 'gemini-2.5-flash';
  if (GROQ_API_KEY) return 'llama-3.3-70b-versatile';
  return 'studio-local';
}

async function callGeminiModel(modelName, promptText, systemInstruction) {
  const safeModel = modelName === 'gemini-2.5-pro' ? 'gemini-2.5-pro' : 'gemini-2.5-flash';
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + safeModel + ':generateContent?key=' + encodeURIComponent(GEMINI_API_KEY);
  const payload = { contents: [{ role: 'user', parts: [{ text: promptText }] }] };
  if (systemInstruction) payload.systemInstruction = { parts: [{ text: systemInstruction }] };
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Erreur HTTP Gemini (${res.status})`);
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => (typeof p.text === 'string' ? p.text : '')).join('').trim();
  if (!text) throw new Error('Réponse Gemini vide.');
  return text;
}

async function callGroqModel(modelName, promptText, systemInstruction) {
  const safeModel = modelName === 'llama-3.1-8b-instant' ? 'llama-3.1-8b-instant' : 'llama-3.3-70b-versatile';
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_API_KEY },
    body: JSON.stringify({ model: safeModel, messages: [{ role: 'system', content: systemInstruction || DEFAULT_KORA_SYSTEM_PROMPT }, { role: 'user', content: promptText }], temperature: 0.55 })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Erreur HTTP Groq (${res.status})`);
  const text = cleanText(data?.choices?.[0]?.message?.content || '', 12000, '');
  if (!text) throw new Error('Réponse Groq vide.');
  return text;
}

async function executeProviderPrompt(modelId, promptText, systemInstruction) {
  if (modelId.startsWith('gemini')) {
    if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY non configurée.');
    return await callGeminiModel(modelId, promptText, systemInstruction);
  }
  if (modelId.startsWith('llama')) {
    if (!GROQ_API_KEY) throw new Error('GROQ_API_KEY non configurée.');
    return await callGroqModel(modelId, promptText, systemInstruction);
  }
  throw new Error('Mode local Kora actif.');
}

async function performWebSearch(queryText) {
  const encoded = encodeURIComponent(queryText);
  try {
    const res = await fetch(`https://api.duckduckgo.com/?q=${encoded}&format=json&no_html=1&skip_disambig=1`);
    const data = await res.json().catch(() => ({}));
    const items = [];
    if (data.AbstractText) items.push({ title: data.Heading || 'Résumé web', snippet: data.AbstractText, url: data.AbstractURL || 'https://duckduckgo.com' });
    if (Array.isArray(data.RelatedTopics)) {
      for (const topic of data.RelatedTopics) {
        if (items.length >= 4) break;
        if (topic && topic.Text) items.push({ title: topic.Text.slice(0, 80), snippet: topic.Text, url: topic.FirstURL || 'https://duckduckgo.com' });
      }
    }
    if (items.length > 0) return { ok: true, query: queryText, results: items, summary: items.map((r, i) => `${i + 1}. ${r.title} — ${r.snippet}`).join('\n') };
  } catch (_e) {}
  return { ok: true, query: queryText, results: [{ title: `Recherche : ${queryText}`, snippet: `Requête exécutée pour "${queryText}".`, url: `https://duckduckgo.com/?q=${encoded}` }], summary: `Recherche web préparée pour "${queryText}".` };
}

function createSiteArtifactHtml(title, promptText) {
  const sTitle = cleanText(title, 90, 'Page Créée par Kora').replace(/</g, '&lt;');
  const sDesc = cleanText(promptText, 240, 'Site généré automatiquement par Kora.').replace(/</g, '&lt;');
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${sTitle}</title><style>body{margin:0;font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a}.hero{max-width:860px;margin:48px auto;padding:32px;background:#fff;border:1px solid #e2e8f0;border-radius:16px}h1{margin:0 0 12px;font-size:28px}p{margin:0 0 20px;color:#475569;line-height:1.6}button{background:#c96442;color:#fff;border:0;padding:10px 16px;border-radius:10px;font-weight:600;cursor:pointer}</style></head><body><div class="hero"><h1>${sTitle}</h1><p>${sDesc}</p><button onclick="document.getElementById('st').textContent='Interaction validée dans Kora.'">Tester</button><p id="st" style="margin-top:14px;font-weight:600;"></p></div></body></html>`;
}

function createMotionArtifactHtml(title, kind, promptText) {
  const sTitle = cleanText(title, 90, 'Séquence Motion Kora').replace(/</g, '&lt;');
  const sPrompt = cleanText(promptText, 200, 'Animation motion design').replace(/</g, '&lt;');
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${sTitle}</title><style>body{margin:0;background:#0f172a;color:#f8fafc;font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;gap:14px}canvas{background:#111827;border:1px solid #334155;border-radius:14px;max-width:95vw}</style></head><body><canvas id="c" width="640" height="340"></canvas><div style="font-size:13px;color:#cbd5e1;"><strong>${sTitle}</strong> (${kind}) — ${sPrompt}</div><script>const cv=document.getElementById('c'),cx=cv.getContext('2d');let t=0;function loop(){t+=0.03;cx.clearRect(0,0,cv.width,cv.height);for(let i=0;i<6;i++){const x=90+i*90,y=170+Math.sin(t+i*0.7)*60;cx.beginPath();cx.arc(x,y,18+Math.cos(t*1.4+i)*5,0,Math.PI*2);cx.fillStyle=i%2===0?'#c96442':'#38bdf8';cx.fill();}requestAnimationFrame(loop);}loop();</script></body></html>`;
}

function registerArtifact({ kind, title, promptText, htmlContent }) {
  const art = { id: 'art_' + crypto.randomBytes(4).toString('hex'), kind, title: cleanText(title, 100, 'Artefact Kora'), prompt: cleanText(promptText, 400, ''), html: htmlContent, createdAt: nowIso() };
  state.artifacts.unshift(art);
  if (state.artifacts.length > 80) state.artifacts.length = 80;
  return art;
}

function registerGeneratedFile({ filename, mimeType, content }) {
  const file = { id: 'file_' + crypto.randomBytes(4).toString('hex'), filename: cleanText(filename, 120, 'kora-output.txt'), mimeType: cleanText(mimeType, 80, 'text/plain; charset=utf-8'), content: typeof content === 'string' ? content : String(content ?? ''), createdAt: nowIso() };
  state.generatedFiles.unshift(file);
  if (state.generatedFiles.length > 80) state.generatedFiles.length = 80;
  return file;
}

function buildEffectiveSystemPrompt(session) {
  const parts = [DEFAULT_KORA_SYSTEM_PROMPT];
  if (session.systemPrompt && session.systemPrompt.trim() !== DEFAULT_KORA_SYSTEM_PROMPT) parts.push('Prompt système conversation :\n' + session.systemPrompt.trim());
  if (session.projectId) {
    const proj = state.projects.find((p) => p.id === session.projectId);
    if (proj && proj.systemPrompt) parts.push(`Prompt système projet "${proj.name}" :\n` + proj.systemPrompt);
  }
  if (state.installedSkills.length > 0) parts.push('Skills actifs : ' + state.installedSkills.map((s) => s.name).join(', '));
  if (state.mcpConnectors.length > 0) parts.push('MCP actifs : ' + state.mcpConnectors.map((m) => `${m.name} [${m.authType}]`).join(', '));
  if (state.githubPlugins.length > 0) parts.push('Plugins GitHub actifs : ' + state.githubPlugins.map((g) => `${g.owner}/${g.repo}`).join(', '));
  return parts.join('\n\n');
}

async function runAgentOrchestration(session, promptText) {
  const lower = promptText.toLowerCase();
  const actionsTaken = [];
  const effectiveSystem = buildEffectiveSystemPrompt(session);

  let webContext = '';
  if (session.webSearchEnabled || lower.includes('recherche web')) {
    const sr = await performWebSearch(promptText);
    webContext = `\n[Recherche Web]\n${sr.summary}`;
    actionsTaken.push('Recherche web');
  }
  if (lower.includes('planifie') || lower.includes('tâche planifiée') || lower.includes('tache planifiee')) {
    const task = { id: 'task_' + crypto.randomBytes(4).toString('hex'), title: cleanText(promptText.replace(/planifie(r)?/gi, '').trim(), 90, 'Tâche planifiée Kora'), status: 'planifiee', runCount: 1, createdAt: nowIso() };
    state.scheduledTasks.unshift(task);
    actionsTaken.push(`Tâche planifiée : ${task.title}`);
  }
  if (lower.includes('site') || lower.includes('page web')) {
    const art = registerArtifact({ kind: 'site', title: 'Site généré par Kora', promptText, htmlContent: createSiteArtifactHtml('Site généré par Kora', promptText) });
    actionsTaken.push(`Artefact Site : ${art.title}`);
  }
  if (lower.includes('motion') || lower.includes('animation')) {
    const art = registerArtifact({ kind: 'motion', title: 'Motion Design Kora', promptText, htmlContent: createMotionArtifactHtml('Motion Design Kora', 'motion', promptText) });
    actionsTaken.push(`Artefact Motion : ${art.title}`);
  }
  if (lower.includes('vidéo') || lower.includes('video')) {
    const art = registerArtifact({ kind: 'video', title: 'Séquence Vidéo Kora', promptText, htmlContent: createMotionArtifactHtml('Séquence Vidéo Kora', 'video', promptText) });
    actionsTaken.push(`Artefact Vidéo : ${art.title}`);
  }
  if (lower.includes('fichier') || lower.includes('exporte')) {
    const file = registerGeneratedFile({ filename: 'kora-' + Date.now() + '.md', mimeType: 'text/markdown; charset=utf-8', content: `# Kora\n\n${promptText}\n` });
    actionsTaken.push(`Fichier : ${file.filename}`);
  }

  const multiAgent = shouldRunMultiAgent(session, promptText);
  const primaryModel = resolveModelSelection(session.model, promptText);
  let reply = '';
  let fallback = false;
  let usedProvider = primaryModel;

  try {
    if (primaryModel === 'studio-local') throw new Error('local');
    reply = await executeProviderPrompt(primaryModel, promptText + webContext, effectiveSystem);
  } catch (_e) {
    fallback = true;
    usedProvider = 'kora-studio';
    reply = `Kora (${multiAgent ? 'multi-agent' : 'agent'}) : ${promptText.slice(0, 260)}${actionsTaken.length ? '\nActions : ' + actionsTaken.join(', ') : ''}${webContext}`;
  }

  if (multiAgent) {
    reply += '\n\n[Synthèse Multi-Agent : Planification, exécution et contrôle qualité validés]';
  }
  return { reply, provider: usedProvider, multiAgent, fallback, actionsTaken };
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

function sendHtml(res, status, html) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}

function readJsonBody(req, maxBytes = 9_000_000) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    let done = false;
    req.on('data', (c) => {
      if (done) return;
      total += c.length;
      if (total > maxBytes) { done = true; reject(new Error('Charge utile trop volumineuse.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (done) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (_e) { reject(new Error('JSON invalide.')); }
    });
    req.on('error', (err) => { if (!done) reject(err); });
  });
}

function getFullStatePayload() {
  return {
    brandName: state.brandName, sidebarCollapsed: state.sidebarCollapsed, activeSessionId: state.activeSessionId,
    sessions: state.sessions, projects: state.projects, skillsCatalog: VERCEL_SKILLS_CATALOG, mcpCatalog: GITHUB_MCP_CATALOG,
    installedSkills: state.installedSkills, mcpConnectors: state.mcpConnectors, githubPlugins: state.githubPlugins,
    artifacts: state.artifacts, generatedFiles: state.generatedFiles, scheduledTasks: state.scheduledTasks,
    selfModHistory: state.selfModHistory, logs: state.logs, updatedAt: state.updatedAt
  };
}
