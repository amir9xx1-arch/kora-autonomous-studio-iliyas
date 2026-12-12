#!/usr/bin/env node
'use strict';

const http = require('http');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GROQ_API_KEY = (process.env.GROQ_API_KEY || '').trim();
const MAX_LOGS = 200;
const MAX_AUDIO_BASE64_CHARS = 6_000_000;

function nowIso() {
  return new Date().toISOString();
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function cleanText(value, maxLen = 4000, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

const VALID_VIEWPORTS = new Set(['auto', 'desktop', 'tablet', 'mobile', 'dual']);
const VALID_MODES = new Set(['auto', 'gemini', 'groq', 'studio']);
const VALID_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr']);
const VALID_ASPECT_RATIOS = new Set(['1:1', '9:16', '16:9', '4:3', '3:4']);

function createDefaultSession(title = 'Session principale') {
  const id = 'sess_' + crypto.randomBytes(4).toString('hex');
  return {
    id,
    title,
    mode: 'auto',
    createdAt: nowIso(),
    updatedAt: nowIso(),
    messages: [
      {
        id: 'msg_' + crypto.randomBytes(4).toString('hex'),
        role: 'assistant',
        provider: 'system',
        content:
          'Kora Autonomous Studio (ILIYAS) est prêt. Choisissez un mode (Auto, Gemini, Groq ou Studio), ajustez le format d\'affichage ou le double écran, et lancez une requête.',
        createdAt: nowIso()
      }
    ]
  };
}

const initialSession = createDefaultSession('Session principale');

const state = {
  viewportPreset: 'auto',
  dualSplitRatio: 50,
  dualSyncScroll: true,
  activeSessionId: initialSession.id,
  sessions: {
    [initialSession.id]: initialSession
  },
  logs: [],
  updatedAt: nowIso()
};

function addLog(level, category, message, meta = {}) {
  const entry = {
    id: 'log_' + crypto.randomBytes(4).toString('hex'),
    level: cleanText(level, 20, 'info'),
    category: cleanText(category, 40, 'system'),
    message: cleanText(message, 600, ''),
    meta,
    createdAt: nowIso()
  };
  state.logs.unshift(entry);
  if (state.logs.length > MAX_LOGS) {
    state.logs.length = MAX_LOGS;
  }
  state.updatedAt = nowIso();
  return entry;
}

addLog('info', 'startup', 'Initialisation de Kora Autonomous Studio (ILIYAS)', {
  port: PORT,
  hasGeminiKey: Boolean(GEMINI_API_KEY),
  hasGroqKey: Boolean(GROQ_API_KEY)
});

function getActiveSession() {
  if (state.activeSessionId && state.sessions[state.activeSessionId]) {
    return state.sessions[state.activeSessionId];
  }
  const firstId = Object.keys(state.sessions)[0];
  if (firstId) {
    state.activeSessionId = firstId;
    return state.sessions[firstId];
  }
  const created = createDefaultSession('Session principale');
  state.sessions[created.id] = created;
  state.activeSessionId = created.id;
  return created;
}

function resolveProvider(requestedMode, promptText) {
  const mode = VALID_MODES.has(requestedMode) ? requestedMode : 'auto';
  if (mode === 'studio') return 'studio';
  if (mode === 'gemini') return 'gemini';
  if (mode === 'groq') return 'groq';

  const lower = promptText.toLowerCase();
  if (
    lower.includes('vite') ||
    lower.includes('rapide') ||
    lower.includes('résumé') ||
    lower.includes('resume') ||
    lower.includes('transcription')
  ) {
    if (GROQ_API_KEY) return 'groq';
    if (GEMINI_API_KEY) return 'gemini';
    return 'studio';
  }

  if (GEMINI_API_KEY) return 'gemini';
  if (GROQ_API_KEY) return 'groq';
  return 'studio';
}

async function callGeminiText(promptText) {
  const url =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' +
    encodeURIComponent(GEMINI_API_KEY);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: promptText }] }]
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.error?.message || `Erreur HTTP Gemini (${res.status})`;
    throw new Error(errMsg);
  }
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('')
    .trim();
  if (!text) {
    throw new Error('Réponse Gemini vide.');
  }
  return text;
}

async function callGroqText(promptText) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + GROQ_API_KEY
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [
        {
          role: 'system',
          content:
            'Tu es Kora Autonomous Studio (ILIYAS). Réponds de manière claire, structurée, concise et utile en français.'
        },
        { role: 'user', content: promptText }
      ],
      temperature: 0.5
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.error?.message || `Erreur HTTP Groq (${res.status})`;
    throw new Error(errMsg);
  }
  const text = cleanText(data?.choices?.[0]?.message?.content || '', 12000, '');
  if (!text) {
    throw new Error('Réponse Groq vide.');
  }
  return text;
}

function buildStudioFallbackResponse(provider, promptText) {
  const missingKey =
    provider === 'gemini'
      ? 'GEMINI_API_KEY'
      : provider === 'groq'
        ? 'GROQ_API_KEY'
        : 'GEMINI_API_KEY ou GROQ_API_KEY';

  return [
    `Mode de routage : ${provider.toUpperCase()} (repli non bloquant — variable requise : ${missingKey}).`,
    `Requête reçue : "${promptText.slice(0, 240)}"`,
    'Actions préparées :',
    '1. Plan d\'exécution structuré en étapes vérifiables.',
    '2. Vérification de l\'affichage (Auto / Bureau / Tablette / Mobile / Double écran) et journalisation dans /api/logs.',
    `3. Pour activer les appels externes directs vers ${provider.toUpperCase()}, définissez ${missingKey} dans les variables d'environnement du service puis redéployez.`
  ].join('\n');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(html);
}

function readJsonBody(req, maxBytes = 8_500_000) {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        aborted = true;
        reject(new Error('Charge utile trop volumineuse.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (_err) {
        reject(new Error('JSON invalide dans le corps de la requête.'));
      }
    });

    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

function renderStudioHtml() {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kora Autonomous Studio (ILIYAS)</title>
  <style>
    :root {
      --bg: #f6f7f9;
      --surface: #ffffff;
      --surface-alt: #f0f2f6;
      --border: #d9dfe8;
      --text: #141821;
      --muted: #586375;
      --accent: #1d4ed8;
      --accent-soft: #eef4ff;
      --ok-bg: #ecfdf3;
      --ok-text: #166534;
      --warn-bg: #fffbeb;
      --warn-text: #92400e;
      --err-bg: #fef2f2;
      --err-text: #991b1b;
      --radius: 12px;
    }

    * {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 15px;
      line-height: 1.5;
      overflow-x: hidden;
      max-width: 100%;
    }

    .topbar {
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 12px 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      max-width: 100%;
    }

    .brand {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .brand-title {
      font-weight: 700;
      font-size: 16px;
      letter-spacing: -0.01em;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      background: var(--surface-alt);
      color: var(--muted);
      border: 1px solid var(--border);
    }

    .badge.ok {
      background: var(--ok-bg);
      color: var(--ok-text);
      border-color: #bbf7d0;
    }

    .badge.warn {
      background: var(--warn-bg);
      color: var(--warn-text);
      border-color: #fde68a;
    }

    .controls-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      max-width: 100%;
    }

    .btn-group {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px;
      background: var(--surface-alt);
      padding: 4px;
      border-radius: 10px;
      border: 1px solid var(--border);
      max-width: 100%;
    }

    button, select, input, textarea {
      font: inherit;
      color: var(--text);
      max-width: 100%;
    }

    button {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 7px 12px;
      cursor: pointer;
      font-weight: 500;
      transition: background 0.15s ease, border-color 0.15s ease;
    }

    button:hover {
      background: var(--surface-alt);
    }

    button.active {
      background: var(--accent);
      color: #ffffff;
      border-color: var(--accent);
    }

    button.primary {
      background: var(--accent);
      color: #ffffff;
      border-color: var(--accent);
      font-weight: 600;
    }

    button.primary:hover {
      background: #1e40af;
    }

    select, input[type="text"], input[type="range"], textarea {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 10px;
    }

    textarea {
      width: 100%;
      min-height: 92px;
      resize: vertical;
    }

    .shell {
      width: 100%;
      max-width: 1440px;
      margin: 0 auto;
      padding: 16px;
      display: grid;
      grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
      gap: 16px;
      transition: max-width 0.2s ease;
    }

    .shell.preset-desktop {
      max-width: 1440px;
      grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    }

    .shell.preset-tablet {
      max-width: 920px;
      grid-template-columns: minmax(0, 1fr);
    }

    .shell.preset-mobile {
      max-width: 460px;
      grid-template-columns: minmax(0, 1fr);
    }

    .shell.preset-dual {
      max-width: 1440px;
      grid-template-columns: minmax(0, var(--dual-left, 50%)) minmax(0, var(--dual-right, 50%));
    }

    @media (max-width: 960px) {
      .shell {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    .col {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
    }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 14px;
      min-width: 0;
      max-width: 100%;
    }

    .card-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 10px;
    }

    .card-title {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
    }

    .muted {
      color: var(--muted);
      font-size: 13px;
    }

    #msg {
      padding: 10px 12px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 500;
      background: var(--accent-soft);
      color: var(--accent);
      border: 1px solid #bfdbfe;
      word-break: break-word;
    }

    #msg.warn {
      background: var(--warn-bg);
      color: var(--warn-text);
      border-color: #fde68a;
    }

    #msg.err {
      background: var(--err-bg);
      color: var(--err-text);
      border-color: #fecaca;
    }

    #msg.ok {
      background: var(--ok-bg);
      color: var(--ok-text);
      border-color: #bbf7d0;
    }

    .chat-stream {
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 360px;
      overflow-y: auto;
      padding: 4px;
      margin-bottom: 12px;
    }

    .bubble {
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--surface-alt);
      white-space: pre-wrap;
      word-break: break-word;
      font-size: 14px;
    }

    .bubble.user {
      background: var(--accent-soft);
      border-color: #bfdbfe;
      align-self: flex-end;
      max-width: 92%;
    }

    .bubble.assistant {
      background: var(--surface);
      align-self: stretch;
    }

    .bubble-meta {
      font-size: 11px;
      color: var(--muted);
      margin-bottom: 4px;
      font-weight: 600;
    }

    .form-grid {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .inline-fields {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }

    .dual-controls {
      display: none;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      padding-top: 8px;
      border-top: 1px solid var(--border);
      margin-top: 8px;
      font-size: 13px;
    }

    .dual-controls.visible {
      display: flex;
    }

    .logs-box {
      max-height: 240px;
      overflow-y: auto;
      background: var(--surface-alt);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
    }

    .log-item {
      padding: 4px 0;
      border-bottom: 1px dashed var(--border);
      word-break: break-word;
    }

    .log-item:last-child {
      border-bottom: none;
    }

    .result-box {
      margin-top: 8px;
      padding: 10px;
      border-radius: 8px;
      background: var(--surface-alt);
      border: 1px solid var(--border);
      font-size: 13px;
      white-space: pre-wrap;
      word-break: break-word;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span class="brand-title">Kora Autonomous Studio (ILIYAS)</span>
      <span id="healthBadge" class="badge">Vérification…</span>
      <span id="keysBadge" class="badge">Clés : chargement…</span>
    </div>

    <div class="controls-row" role="group" aria-label="Formats d'affichage">
      <div class="btn-group" id="viewportButtons">
        <button type="button" data-vp="auto">Auto</button>
        <button type="button" data-vp="desktop">Bureau</button>
        <button type="button" data-vp="tablet">Tablette</button>
        <button type="button" data-vp="mobile">Mobile</button>
        <button type="button" data-vp="dual">Double écran</button>
      </div>
      <button type="button" id="refreshStateBtn">Actualiser</button>
    </div>
  </header>

  <main id="studioShell" class="shell">
    <section class="col" id="primaryPane">
      <div class="card">
        <div id="msg" role="status" aria-live="polite">Prêt.</div>

        <div id="dualControls" class="dual-controls">
          <label for="dualRatioRange">Répartition gauche/droite : <strong id="dualRatioLabel">50%</strong></label>
          <input id="dualRatioRange" type="range" min="25" max="75" value="50" />
          <label>
            <input id="dualSyncCheckbox" type="checkbox" checked />
            Défilement synchronisé
          </label>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Studio &amp; Agent Multi-Fournisseurs</h2>
          <div class="inline-fields">
            <label for="modeSelect" class="muted">Mode :</label>
            <select id="modeSelect">
              <option value="auto">Auto</option>
              <option value="gemini">Gemini</option>
              <option value="groq">Groq</option>
              <option value="studio">Studio</option>
            </select>
            <button type="button" id="newSessionBtn">Nouvelle session</button>
          </div>
        </div>

        <div id="chatStream" class="chat-stream" aria-live="polite"></div>

        <form id="chatForm" class="form-grid">
          <label for="promptInput" class="muted">Message ou instruction</label>
          <textarea id="promptInput" placeholder="Écrivez votre demande ici..." required></textarea>
          <div class="inline-fields">
            <button type="submit" class="primary" id="sendChatBtn">Envoyer</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Voix (TTS), Transcription (STT) &amp; Image</h2>
        </div>

        <form id="voiceForm" class="form-grid">
          <label for="voiceTextInput" class="muted">Synthèse vocale (/api/voice)</label>
          <div class="inline-fields">
            <input id="voiceTextInput" type="text" placeholder="Texte à préparer pour la voix..." style="flex:1; min-width:180px;" />
            <select id="voiceSelect" aria-label="Profil vocal">
              <option value="Puck">Puck</option>
              <option value="Charon">Charon</option>
              <option value="Kore">Kore</option>
              <option value="Fenrir">Fenrir</option>
              <option value="Aoede">Aoede</option>
              <option value="Leda">Leda</option>
              <option value="Orus">Orus</option>
              <option value="Zephyr">Zephyr</option>
            </select>
            <button type="submit">Préparer Voix</button>
          </div>
        </form>

        <hr style="border:none; border-top:1px solid var(--border); margin:12px 0;" />

        <form id="transcribeForm" class="form-grid">
          <label for="audioFileInput" class="muted">Transcription audio (/api/transcribe — fichier audio ou base64)</label>
          <div class="inline-fields">
            <input id="audioFileInput" type="file" accept="audio/*" />
            <input id="audioBase64Input" type="text" placeholder="Ou chaîne base64 audio..." style="flex:1; min-width:160px;" />
            <button type="submit">Transcrire</button>
          </div>
        </form>

        <hr style="border:none; border-top:1px solid var(--border); margin:12px 0;" />

        <form id="imageForm" class="form-grid">
          <label for="imagePromptInput" class="muted">Génération / préparation image (/api/image)</label>
          <div class="inline-fields">
            <input id="imagePromptInput" type="text" placeholder="Description visuelle..." style="flex:1; min-width:180px;" />
            <select id="aspectRatioSelect" aria-label="Format d'image">
              <option value="9:16">9:16</option>
              <option value="16:9">16:9</option>
              <option value="1:1">1:1</option>
              <option value="4:3">4:3</option>
              <option value="3:4">3:4</option>
            </select>
            <button type="submit">Générer Image</button>
          </div>
        </form>

        <div id="mediaResult" class="result-box">Aucun traitement multimédia lancé pour le moment.</div>
      </div>
    </section>

    <aside class="col" id="secondaryPane">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Journal d'activité (/api/logs)</h2>
          <button type="button" id="refreshLogsBtn">Rafraîchir les logs</button>
        </div>
        <div id="logsBox" class="logs-box">Chargement des journaux…</div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">État du studio (/api/state)</h2>
        </div>
        <div id="stateSummary" class="muted">Chargement de l'état…</div>
      </div>
    </aside>
  </main>

  <script>
    (function () {
      const state = {
        viewportPreset: 'auto',
        dualSplitRatio: 50,
        dualSyncScroll: true,
        sessions: {},
        activeSessionId: null,
        logs: []
      };

      const shell = document.getElementById('studioShell');
      const msgEl = document.getElementById('msg');
      const healthBadge = document.getElementById('healthBadge');
      const keysBadge = document.getElementById('keysBadge');
      const dualControls = document.getElementById('dualControls');
      const dualRatioRange = document.getElementById('dualRatioRange');
      const dualRatioLabel = document.getElementById('dualRatioLabel');
      const dualSyncCheckbox = document.getElementById('dualSyncCheckbox');
      const modeSelect = document.getElementById('modeSelect');
      const chatStream = document.getElementById('chatStream');
      const logsBox = document.getElementById('logsBox');
      const stateSummary = document.getElementById('stateSummary');
      const mediaResult = document.getElementById('mediaResult');

      function setMsg(text, kind = 'info') {
        msgEl.textContent = text;
        msgEl.className = kind === 'info' ? '' : kind;
      }

      function detectAutoViewport() {
        const w = window.innerWidth;
        if (w < 640) return 'mobile';
        if (w < 1024) return 'tablet';
        return 'desktop';
      }

      function applyViewportVisuals() {
        const effective = state.viewportPreset === 'auto' ? detectAutoViewport() : state.viewportPreset;
        const ratio = Math.min(75, Math.max(25, Number(state.dualSplitRatio) || 50));

        shell.className = 'shell preset-' + effective;
        shell.style.setProperty('--dual-left', ratio + '%');
        shell.style.setProperty('--dual-right', (100 - ratio) + '%');

        dualRatioRange.value = String(ratio);
        dualRatioLabel.textContent = ratio + '% / ' + (100 - ratio) + '%';
        dualSyncCheckbox.checked = Boolean(state.dualSyncScroll);

        if (state.viewportPreset === 'dual') {
          dualControls.classList.add('visible');
        } else {
          dualControls.classList.remove('visible');
        }

        document.querySelectorAll('#viewportButtons button').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.vp === state.viewportPreset);
        });
      }

      function renderChat() {
        const session = state.sessions[state.activeSessionId];
        if (!session) {
          chatStream.innerHTML = '<div class="muted">Aucune session active.</div>';
          return;
        }
        modeSelect.value = session.mode || 'auto';
        chatStream.innerHTML = session.messages
          .map((m) => {
            const roleLabel = m.role === 'user' ? 'Vous' : 'Kora';
            const provLabel = m.provider ? ' · ' + m.provider : '';
            const div = document.createElement('div');
            div.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant');
            const meta = document.createElement('div');
            meta.className = 'bubble-meta';
            meta.textContent = roleLabel + provLabel;
            const body = document.createElement('div');
            body.textContent = m.content;
            div.appendChild(meta);
            div.appendChild(body);
            return div.outerHTML;
          })
          .join('');
        chatStream.scrollTop = chatStream.scrollHeight;
      }

      function renderLogs() {
        if (!Array.isArray(state.logs) || state.logs.length === 0) {
          logsBox.textContent = 'Aucun événement journalisé.';
          return;
        }
        logsBox.innerHTML = state.logs
          .slice(0, 60)
          .map((entry) => {
            const line = document.createElement('div');
            line.className = 'log-item';
            const timePart = (entry.createdAt || '').slice(11, 19);
            line.textContent = '[' + timePart + '] [' + entry.level + '/' + entry.category + '] ' + entry.message;
            return line.outerHTML;
          })
          .join('');
      }

      function renderSummary() {
        const sessionCount = Object.keys(state.sessions || {}).length;
        const logCount = (state.logs || []).length;
        stateSummary.textContent =
          'Affichage : ' + (state.viewportPreset) + ' · Sessions : ' + (sessionCount) + ' · Entrées de journal : ' + (logCount);
      }

      function applyServerState(payload) {
        if (!payload || typeof payload !== 'object') return;
        if (payload.viewportPreset) state.viewportPreset = payload.viewportPreset;
        if (typeof payload.dualSplitRatio === 'number') state.dualSplitRatio = payload.dualSplitRatio;
        if (typeof payload.dualSyncScroll === 'boolean') state.dualSyncScroll = payload.dualSyncScroll;
        if (payload.sessions && typeof payload.sessions === 'object') state.sessions = payload.sessions;
        if (payload.activeSessionId) state.activeSessionId = payload.activeSessionId;
        if (Array.isArray(payload.logs)) state.logs = payload.logs;

        applyViewportVisuals();
        renderChat();
        renderLogs();
        renderSummary();
      }

      async function checkHealth() {
        try {
          const res = await fetch('/healthz');
          const data = await res.json();
          if (res.ok && data.ok) {
            healthBadge.textContent = 'Santé : OK';
            healthBadge.className = 'badge ok';
            const g = data.providers?.gemini ? 'Gemini: OK' : 'Gemini: non configurée';
            const q = data.providers?.groq ? 'Groq: OK' : 'Groq: non configurée';
            keysBadge.textContent = '' + (g) + ' · ' + (q);
            keysBadge.className =
              data.providers?.gemini || data.providers?.groq ? 'badge ok' : 'badge warn';
          } else {
            healthBadge.textContent = 'Santé : dégradée';
            healthBadge.className = 'badge warn';
          }
        } catch (_err) {
          healthBadge.textContent = 'Santé : indisponible';
          healthBadge.className = 'badge warn';
        }
      }

      async function loadState() {
        const res = await fetch('/api/state');
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Impossible de charger /api/state.');
        }
        applyServerState(data);
      }

      async function loadLogs() {
        const res = await fetch('/api/logs');
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Impossible de charger /api/logs.');
        }
        state.logs = Array.isArray(data.logs) ? data.logs : [];
        renderLogs();
        renderSummary();
      }

      async function updateViewport(patch) {
        const body = {
          viewportPreset: patch.viewportPreset ?? state.viewportPreset,
          dualSplitRatio: patch.dualSplitRatio ?? state.dualSplitRatio,
          dualSyncScroll: patch.dualSyncScroll ?? state.dualSyncScroll
        };
        const res = await fetch('/api/viewport', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Mise à jour du format refusée.');
        }
        applyServerState(data.state || data);
        setMsg('Affichage mis à jour (' + (state.viewportPreset) + ').', 'ok');
      }

      document.querySelectorAll('#viewportButtons button').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await updateViewport({ viewportPreset: btn.dataset.vp });
          } catch (err) {
            setMsg(err.message, 'err');
          }
        });
      });

      dualRatioRange.addEventListener('input', () => {
        const v = Number(dualRatioRange.value);
        dualRatioLabel.textContent = v + '% / ' + (100 - v) + '%';
        shell.style.setProperty('--dual-left', v + '%');
        shell.style.setProperty('--dual-right', (100 - v) + '%');
      });

      dualRatioRange.addEventListener('change', async () => {
        try {
          await updateViewport({ dualSplitRatio: Number(dualRatioRange.value) });
        } catch (err) {
          setMsg(err.message, 'err');
        }
      });

      dualSyncCheckbox.addEventListener('change', async () => {
        try {
          await updateViewport({ dualSyncScroll: dualSyncCheckbox.checked });
        } catch (err) {
          setMsg(err.message, 'err');
        }
      });

      let syncingScroll = false;
      function syncPaneScroll(source, target) {
        if (!state.dualSyncScroll || state.viewportPreset !== 'dual' || syncingScroll) return;
        syncingScroll = true;
        const maxSrc = Math.max(1, source.scrollHeight - source.clientHeight);
        const maxTgt = Math.max(0, target.scrollHeight - target.clientHeight);
        const ratio = source.scrollTop / maxSrc;
        target.scrollTop = ratio * maxTgt;
        window.requestAnimationFrame(() => {
          syncingScroll = false;
        });
      }

      window.addEventListener('scroll', () => {
        if (!state.dualSyncScroll || state.viewportPreset !== 'dual' || syncingScroll) return;
        syncingScroll = true;
        const maxDoc = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const ratio = window.scrollY / maxDoc;
        const maxChat = Math.max(0, chatStream.scrollHeight - chatStream.clientHeight);
        chatStream.scrollTop = ratio * maxChat;
        window.requestAnimationFrame(() => {
          syncingScroll = false;
        });
      });

      chatStream.addEventListener('scroll', () => {
        syncPaneScroll(chatStream, logsBox);
      });

      document.getElementById('newSessionBtn').addEventListener('click', async () => {
        try {
          const res = await fetch('/api/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'new_session', mode: modeSelect.value })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Création de session impossible.');
          applyServerState(data.state || data);
          setMsg('Nouvelle session créée.', 'ok');
        } catch (err) {
          setMsg(err.message, 'err');
        }
      });

      modeSelect.addEventListener('change', async () => {
        try {
          const res = await fetch('/api/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'set_mode', mode: modeSelect.value })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Changement de mode impossible.');
          applyServerState(data.state || data);
          setMsg('Mode réglé sur ' + (modeSelect.value) + '.', 'ok');
        } catch (err) {
          setMsg(err.message, 'err');
        }
      });

      document.getElementById('chatForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const inputEl = document.getElementById('promptInput');
        const prompt = inputEl.value.trim();
        if (!prompt) {
          setMsg('Veuillez saisir un message avant d\'envoyer.', 'warn');
          return;
        }
        try {
          setMsg('Traitement de la requête en cours…', 'info');
          const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt,
              mode: modeSelect.value,
              sessionId: state.activeSessionId
            })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Erreur lors de l\'envoi.');
          inputEl.value = '';
          if (data.state) applyServerState(data.state);
          await loadLogs();
          setMsg(data.message || 'Réponse reçue.', data.fallback ? 'warn' : 'ok');
        } catch (err) {
          setMsg(err.message, 'err');
        }
      });

      document.getElementById('voiceForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const text = document.getElementById('voiceTextInput').value.trim();
        const voice = document.getElementById('voiceSelect').value;
        if (!text) {
          setMsg('Saisissez un texte pour préparer la voix.', 'warn');
          return;
        }
        try {
          const res = await fetch('/api/voice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, voice })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Erreur voix.');
          mediaResult.textContent = JSON.stringify(data, null, 2);
          await loadLogs();
          setMsg(data.message || 'Demande voix enregistrée.', data.configured ? 'ok' : 'warn');
        } catch (err) {
          setMsg(err.message, 'err');
        }
      });

      function readFileAsBase64(file) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = String(reader.result || '');
            const commaIdx = result.indexOf(',');
            resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
          };
          reader.onerror = () => reject(new Error('Lecture du fichier audio impossible.'));
          reader.readAsDataURL(file);
        });
      }

      document.getElementById('transcribeForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const fileInput = document.getElementById('audioFileInput');
        const manualB64 = document.getElementById('audioBase64Input').value.trim();
        let audioBase64 = manualB64;
        let mimeType = 'audio/webm';

        try {
          if (fileInput.files && fileInput.files[0]) {
            const file = fileInput.files[0];
            mimeType = file.type || mimeType;
            audioBase64 = await readFileAsBase64(file);
          }
          if (!audioBase64) {
            setMsg('Fournissez un fichier audio ou une chaîne base64.', 'warn');
            return;
          }
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Erreur transcription.');
          mediaResult.textContent = JSON.stringify(data, null, 2);
          await loadLogs();
          setMsg(data.message || 'Demande transcription enregistrée.', data.configured ? 'ok' : 'warn');
        } catch (err) {
          setMsg(err.message, 'err');
        }
      });

      document.getElementById('imageForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const prompt = document.getElementById('imagePromptInput').value.trim();
        const aspectRatio = document.getElementById('aspectRatioSelect').value;
        if (!prompt) {
          setMsg('Saisissez une description pour la génération d\'image.', 'warn');
          return;
        }
        try {
          const res = await fetch('/api/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt, aspectRatio })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Erreur image.');
          mediaResult.textContent = JSON.stringify(data, null, 2);
          await loadLogs();
          setMsg(data.message || 'Demande image enregistrée.', data.configured ? 'ok' : 'warn');
        } catch (err) {
          setMsg(err.message, 'err');
        }
      });

      document.getElementById('refreshLogsBtn').addEventListener('click', async () => {
        try {
          await loadLogs();
          setMsg('Journaux actualisés.', 'ok');
        } catch (err) {
          setMsg(err.message, 'err');
        }
      });

      document.getElementById('refreshStateBtn').addEventListener('click', async () => {
        try {
          await Promise.all([checkHealth(), loadState()]);
          setMsg('État et santé actualisés.', 'ok');
        } catch (err) {
          setMsg(err.message, 'err');
        }
      });

      window.addEventListener('resize', () => {
        if (state.viewportPreset === 'auto') {
          applyViewportVisuals();
        }
      });

      Promise.all([checkHealth(), loadState()]).catch((err) => {
        setMsg(err.message || 'Erreur d\'initialisation.', 'err');
      });
    })();
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (method === 'GET' && pathname === '/healthz') {
      return sendJson(res, 200, {
        ok: true,
        service: 'kora-autonomous-studio',
        version: 'single-file',
        timestamp: nowIso(),
        providers: {
          gemini: Boolean(GEMINI_API_KEY),
          groq: Boolean(GROQ_API_KEY)
        }
      });
    }

    if (method === 'GET' && pathname === '/') {
      return sendHtml(res, 200, renderStudioHtml());
    }

    if (method === 'GET' && pathname === '/api/state') {
      return sendJson(res, 200, {
        viewportPreset: state.viewportPreset,
        dualSplitRatio: state.dualSplitRatio,
        dualSyncScroll: state.dualSyncScroll,
        activeSessionId: state.activeSessionId,
        sessions: state.sessions,
        logs: state.logs,
        updatedAt: state.updatedAt
      });
    }

    if (method === 'POST' && pathname === '/api/state') {
      const body = await readJsonBody(req);
      const action = cleanText(body.action, 40, '');
      const session = getActiveSession();

      if (action === 'new_session') {
        const nextIdx = Object.keys(state.sessions).length + 1;
        const created = createDefaultSession(`Session ${nextIdx}`);
        if (VALID_MODES.has(body.mode)) {
          created.mode = body.mode;
        }
        state.sessions[created.id] = created;
        state.activeSessionId = created.id;
        state.updatedAt = nowIso();
        addLog('info', 'session', `Nouvelle session créée : ${created.title}`, { sessionId: created.id });
        return sendJson(res, 200, { ok: true, state });
      }

      if (action === 'set_mode') {
        if (!VALID_MODES.has(body.mode)) {
          return sendJson(res, 400, { ok: false, error: 'Mode invalide.' });
        }
        session.mode = body.mode;
        session.updatedAt = nowIso();
        state.updatedAt = nowIso();
        addLog('info', 'mode', `Mode de session réglé sur ${body.mode}`, { sessionId: session.id });
        return sendJson(res, 200, { ok: true, state });
      }

      return sendJson(res, 400, { ok: false, error: 'Action /api/state non reconnue.' });
    }

    if (method === 'POST' && pathname === '/api/viewport') {
      const body = await readJsonBody(req);
      if (body.viewportPreset !== undefined) {
        if (!VALID_VIEWPORTS.has(body.viewportPreset)) {
          return sendJson(res, 400, { ok: false, error: 'Preset d\'affichage invalide.' });
        }
        state.viewportPreset = body.viewportPreset;
      }
      if (body.dualSplitRatio !== undefined) {
        const ratio = Number(body.dualSplitRatio);
        if (!Number.isFinite(ratio)) {
          return sendJson(res, 400, { ok: false, error: 'dualSplitRatio doit être un nombre.' });
        }
        state.dualSplitRatio = clampNumber(ratio, 25, 75, 50);
      }
      if (body.dualSyncScroll !== undefined) {
        state.dualSyncScroll = Boolean(body.dualSyncScroll);
      }
      state.updatedAt = nowIso();
      addLog(
        'info',
        'viewport',
        `Affichage : ${state.viewportPreset}, split ${state.dualSplitRatio}%, sync ${state.dualSyncScroll}`,
        {
          viewportPreset: state.viewportPreset,
          dualSplitRatio: state.dualSplitRatio,
          dualSyncScroll: state.dualSyncScroll
        }
      );
      return sendJson(res, 200, {
        ok: true,
        viewportPreset: state.viewportPreset,
        dualSplitRatio: state.dualSplitRatio,
        dualSyncScroll: state.dualSyncScroll,
        state
      });
    }

    if (method === 'GET' && pathname === '/api/logs') {
      const limit = clampNumber(reqUrl.searchParams.get('limit'), 1, MAX_LOGS, 100);
      return sendJson(res, 200, {
        ok: true,
        count: Math.min(state.logs.length, limit),
        logs: state.logs.slice(0, limit)
      });
    }

    if (method === 'POST' && pathname === '/api/chat') {
      const body = await readJsonBody(req);
      const prompt = cleanText(body.prompt, 8000, '');
      if (!prompt) {
        return sendJson(res, 400, { ok: false, error: 'Le champ prompt est requis.' });
      }

      const requestedMode = cleanText(body.mode, 20, 'auto');
      const session =
        body.sessionId && state.sessions[body.sessionId]
          ? state.sessions[body.sessionId]
          : getActiveSession();
      state.activeSessionId = session.id;
      if (VALID_MODES.has(requestedMode)) {
        session.mode = requestedMode;
      }

      session.messages.push({
        id: 'msg_' + crypto.randomBytes(4).toString('hex'),
        role: 'user',
        provider: requestedMode,
        content: prompt,
        createdAt: nowIso()
      });

      const provider = resolveProvider(session.mode, prompt);
      let replyText = '';
      let fallback = false;

      if (provider === 'gemini' && GEMINI_API_KEY) {
        try {
          replyText = await callGeminiText(prompt);
        } catch (err) {
          fallback = true;
          replyText = `${buildStudioFallbackResponse('gemini', prompt)}\nDétail : ${cleanText(err.message, 240, 'erreur')}`;
          addLog('warn', 'chat', `Repli Gemini : ${cleanText(err.message, 180, 'erreur')}`);
        }
      } else if (provider === 'groq' && GROQ_API_KEY) {
        try {
          replyText = await callGroqText(prompt);
        } catch (err) {
          fallback = true;
          replyText = `${buildStudioFallbackResponse('groq', prompt)}\nDétail : ${cleanText(err.message, 240, 'erreur')}`;
          addLog('warn', 'chat', `Repli Groq : ${cleanText(err.message, 180, 'erreur')}`);
        }
      } else {
        fallback = true;
        replyText = buildStudioFallbackResponse(provider, prompt);
      }

      session.messages.push({
        id: 'msg_' + crypto.randomBytes(4).toString('hex'),
        role: 'assistant',
        provider,
        content: replyText,
        createdAt: nowIso()
      });
      session.updatedAt = nowIso();
      state.updatedAt = nowIso();

      addLog('info', 'chat', `Requête traitée (${provider}, fallback=${fallback})`, {
        sessionId: session.id,
        provider,
        fallback
      });

      return sendJson(res, 200, {
        ok: true,
        provider,
        fallback,
        reply: replyText,
        message: fallback
          ? `Réponse préparée en mode repli (${provider}) — clé externe absente ou indisponible.`
          : `Réponse générée via ${provider}.`,
        state
      });
    }

    if (method === 'POST' && pathname === '/api/voice') {
      const body = await readJsonBody(req);
      const text = cleanText(body.text, 2000, '');
      if (!text) {
        return sendJson(res, 400, { ok: false, error: 'Le champ text est requis pour /api/voice.' });
      }
      const voice = VALID_VOICES.has(body.voice) ? body.voice : 'Puck';
      const configured = Boolean(GEMINI_API_KEY);

      addLog('info', 'voice', `Préparation TTS voix=${voice} (${text.length} car.)`, {
        voice,
        configured
      });

      return sendJson(res, 200, {
        ok: true,
        prepared: true,
        configured,
        voice,
        chars: text.length,
        requiredEnv: configured ? [] : ['GEMINI_API_KEY'],
        message: configured
          ? `Paramètres TTS validés pour la voix ${voice} (${text.length} caractères).`
          : `Synthèse vocale préparée pour la voix ${voice} (GEMINI_API_KEY non configurée).`
      });
    }

    if (method === 'POST' && pathname === '/api/transcribe') {
      const body = await readJsonBody(req);
      const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      if (!audioBase64) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Le champ audioBase64 est requis pour /api/transcribe.'
        });
      }
      if (audioBase64.length > MAX_AUDIO_BASE64_CHARS) {
        return sendJson(res, 413, {
          ok: false,
          error: 'Flux audio trop volumineux.'
        });
      }
      const mimeType = cleanText(body.mimeType, 80, 'audio/webm');
      const configured = Boolean(GROQ_API_KEY);

      addLog('info', 'transcribe', `Demande STT reçue (${mimeType}, ${audioBase64.length} car. base64)`, {
        mimeType,
        configured
      });

      return sendJson(res, 200, {
        ok: true,
        prepared: true,
        configured,
        mimeType,
        encodedLength: audioBase64.length,
        requiredEnv: configured ? [] : ['GROQ_API_KEY'],
        message: configured
          ? `Flux audio validé (${mimeType}) pour transcription.`
          : `Transcription préparée (${mimeType}) — GROQ_API_KEY non configurée.`
      });
    }

    if (method === 'POST' && pathname === '/api/image') {
      const body = await readJsonBody(req);
      const prompt = cleanText(body.prompt, 2000, '');
      if (!prompt) {
        return sendJson(res, 400, { ok: false, error: 'Le champ prompt est requis pour /api/image.' });
      }
      const aspectRatio = VALID_ASPECT_RATIOS.has(body.aspectRatio) ? body.aspectRatio : '9:16';
      const configured = Boolean(GEMINI_API_KEY);

      addLog('info', 'image', `Demande image reçue (format ${aspectRatio})`, {
        aspectRatio,
        configured
      });

      return sendJson(res, 200, {
        ok: true,
        prepared: true,
        configured,
        aspectRatio,
        promptPreview: prompt.slice(0, 160),
        requiredEnv: configured ? [] : ['GEMINI_API_KEY'],
        message: configured
          ? `Requête image validée au format ${aspectRatio}.`
          : `Brief image préparé au format ${aspectRatio} (GEMINI_API_KEY non configurée).`
      });
    }

    return sendJson(res, 404, { ok: false, error: 'Route introuvable.' });
  } catch (err) {
    const status = err && err.message && err.message.includes('volumineuse') ? 413 : 400;
    addLog('error', 'http', `Erreur sur ${method} ${pathname} : ${cleanText(err?.message, 200, 'erreur')}`);
    return sendJson(res, status, {
      ok: false,
      error: cleanText(err?.message, 300, 'Erreur de traitement de la requête.')
    });
  }
});

server.listen(PORT, () => {
  addLog('info', 'listen', `Serveur en écoute sur le port ${PORT}`);
  console.log(`Kora Autonomous Studio listening on port ${PORT}`);
});
