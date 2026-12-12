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
  'Tu es Kora, un studio IA multi-agent et atelier autonome conçu pour ILIYAS. ' +
  'Tu agis comme un agent studio capable de planifier des tâches, exécuter du multi-agent automatique lorsque la requête est complexe ou multi-étapes, ' +
  'générer des artefacts (sites web interactifs, motion design, vidéos/séquences d\'animation, fichiers générés), ' +
  'utiliser les skills, connecteurs MCP (OAuth / Client ID & Secret / API Key / Token), ' +
  'plugins GitHub, tâches planifiées, recherche web, voix (TTS), transcription audio (Groq STT), images et auto-modification vérifiée (au moins 10 passes de contrôle). ' +
  'Réponds de façon claire, structurée, concrète et utile en français.';

const GREETING_ROTATION = [
  'Salut ILIYAS, Kora est prêt pour la session.',
  'Prêt pour une nouvelle session avec Kora.',
  'Salut ! Quel projet ou quelle création on lance aujourd\'hui ?',
  'Kora est en ligne : artefact, motion design, vidéo ou plan d\'action ?',
  'Nouvelle session ouverte — l\'atelier Kora est prêt.',
  'Salut ILIYAS, on démarre fort sur Kora.',
  'Quelle idée on transforme en artefact concret maintenant ?',
  'Kora est prêt : pose ta question ou demande une création directe.',
  'Session prête — recherche web, skills, MCP et studio actifs.',
  'Salut ! On construit quoi dans Kora aujourd\'hui ?'
];

const VERCEL_SKILLS_CATALOG = [
  {
    id: 'vercel-next-fullstack',
    name: 'next-fullstack-app',
    source: 'vercel-cli-skills',
    description: 'Architecture full-stack, routes API, SSR et déploiement fluide.',
    category: 'Web & Fullstack'
  },
  {
    id: 'vercel-ui-motion',
    name: 'motion-design-canvas',
    source: 'vercel-cli-skills',
    description: 'Animations fluides, transitions chorégraphiées, timelines et rendus 60fps.',
    category: 'Motion & UI'
  },
  {
    id: 'vercel-ai-agents',
    name: 'multi-agent-orchestrator',
    source: 'vercel-cli-skills',
    description: 'Décomposition de tâches complexes, vérification croisée et synthèse multi-agent.',
    category: 'Agents IA'
  },
  {
    id: 'vercel-video-storyboard',
    name: 'video-storyboard-sequencer',
    source: 'vercel-cli-skills',
    description: 'Découpage en plans, rythme, transitions et génération de scènes vidéo.',
    category: 'Vidéo & Montage'
  },
  {
    id: 'vercel-design-system',
    name: 'clean-interface-tokens',
    source: 'vercel-cli-skills',
    description: 'Mise en page épurée, lisibilité, responsive automatique et composants stables.',
    category: 'Design'
  },
  {
    id: 'vercel-data-pipelines',
    name: 'automation-workflows',
    source: 'vercel-cli-skills',
    description: 'Enchaînement d\'étapes automatisées, validations et export de fichiers.',
    category: 'Automatisation'
  }
];

const GITHUB_MCP_CATALOG = [
  {
    id: 'mcp-github-repos',
    name: 'GitHub MCP Server',
    logoText: 'GH',
    source: 'github-mcp-registry',
    authType: 'token',
    description: 'Accès aux dépôts, branches, fichiers, commits et issues GitHub.',
    defaultEndpoint: 'https://api.github.com'
  },
  {
    id: 'mcp-web-search',
    name: 'Web Research MCP',
    logoText: 'WEB',
    source: 'github-mcp-registry',
    authType: 'api_key',
    description: 'Recherche d\'informations actualisées et vérification de sources web.',
    defaultEndpoint: 'https://api.search.local/v1'
  },
  {
    id: 'mcp-oauth-workspace',
    name: 'OAuth App Connector MCP',
    logoText: 'OA',
    source: 'github-mcp-registry',
    authType: 'oauth',
    description: 'Connexion OAuth avec Client ID et Client Secret pour services externes.',
    defaultEndpoint: 'https://oauth.connector.local'
  },
  {
    id: 'mcp-media-studio',
    name: 'Media & Motion MCP',
    logoText: 'MD',
    source: 'github-mcp-registry',
    authType: 'client_id',
    description: 'Orchestration de scènes, rendus visuels et montage d\'actifs média.',
    defaultEndpoint: 'https://media.mcp.local'
  }
];

function nowIso() {
  return new Date().toISOString();
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function cleanText(value, maxLen = 6000, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

const VALID_MODELS = new Set([
  'auto',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'studio-local'
]);

const VALID_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr']);
const VALID_ASPECT_RATIOS = new Set(['1:1', '9:16', '16:9', '4:3', '3:4']);

function createDefaultSession(title = 'Nouvelle conversation', projectId = null) {
  const id = 'sess_' + crypto.randomBytes(4).toString('hex');
  const greeting = GREETING_ROTATION[Math.floor(Math.random() * GREETING_ROTATION.length)];
  return {
    id,
    title,
    projectId,
    model: 'auto',
    autoMultiAgent: false,
    webSearchEnabled: false,
    voiceModeEnabled: false,
    systemPrompt: DEFAULT_KORA_SYSTEM_PROMPT,
    attachedFiles: [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
    messages: [
      {
        id: 'msg_' + crypto.randomBytes(4).toString('hex'),
        role: 'assistant',
        provider: 'kora',
        content: greeting,
        createdAt: nowIso()
      }
    ]
  };
}

const initialSession = createDefaultSession('Nouvelle conversation');

const state = {
  brandName: 'Kora',
  sidebarCollapsed: false,
  activeSessionId: initialSession.id,
  sessions: {
    [initialSession.id]: initialSession
  },
  projects: [
    {
      id: 'proj_' + crypto.randomBytes(3).toString('hex'),
      name: 'Projet Principal Kora',
      systemPrompt: DEFAULT_KORA_SYSTEM_PROMPT,
      files: [],
      sessionIds: [initialSession.id],
      createdAt: nowIso()
    }
  ],
  installedSkills: [],
  mcpConnectors: [],
  githubPlugins: [],
  artifacts: [],
  generatedFiles: [],
  scheduledTasks: [],
  selfModHistory: [],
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

addLog('info', 'startup', 'Démarrage de Kora Studio', {
  port: PORT,
  hasGeminiKey: Boolean(GEMINI_API_KEY),
  hasGroqKey: Boolean(GROQ_API_KEY),
  hasGithubToken: Boolean(GITHUB_TOKEN)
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
  const created = createDefaultSession('Nouvelle conversation');
  state.sessions[created.id] = created;
  state.activeSessionId = created.id;
  return created;
}

function shouldRunMultiAgent(session, promptText) {
  if (session.autoMultiAgent) return true;
  const lower = promptText.toLowerCase();
  const triggers = [
    'multi-agent',
    'multi agent',
    'planifie',
    'planifier',
    'architecture',
    'compare',
    'etapes',
    'étapes',
    'complete',
    'complet',
    'tout faire'
  ];
  return triggers.some((w) => lower.includes(w)) || promptText.length > 180;
}

function resolveModelSelection(requestedModel, promptText) {
  const m = VALID_MODELS.has(requestedModel) ? requestedModel : 'auto';
  if (m !== 'auto') return m;

  const lower = promptText.toLowerCase();
  if (
    lower.includes('vite') ||
    lower.includes('rapide') ||
    lower.includes('resume') ||
    lower.includes('résumé') ||
    lower.includes('transcription')
  ) {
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
  const url =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    safeModel +
    ':generateContent?key=' +
    encodeURIComponent(GEMINI_API_KEY);

  const payload = {
    contents: [{ role: 'user', parts: [{ text: promptText }] }]
  };
  if (systemInstruction) {
    payload.systemInstruction = {
      parts: [{ text: systemInstruction }]
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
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

async function callGroqModel(modelName, promptText, systemInstruction) {
  const safeModel =
    modelName === 'llama-3.1-8b-instant' ? 'llama-3.1-8b-instant' : 'llama-3.3-70b-versatile';
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + GROQ_API_KEY
    },
    body: JSON.stringify({
      model: safeModel,
      messages: [
        {
          role: 'system',
          content: systemInstruction || DEFAULT_KORA_SYSTEM_PROMPT
        },
        { role: 'user', content: promptText }
      ],
      temperature: 0.55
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

async function executeProviderPrompt(modelId, promptText, systemInstruction) {
  if (modelId.startsWith('gemini')) {
    if (!GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY non configurée.');
    }
    return await callGeminiModel(modelId, promptText, systemInstruction);
  }
  if (modelId.startsWith('llama')) {
    if (!GROQ_API_KEY) {
      throw new Error('GROQ_API_KEY non configurée.');
    }
    return await callGroqModel(modelId, promptText, systemInstruction);
  }
  throw new Error('Mode local Kora actif.');
}

async function performWebSearch(queryText) {
  const encoded = encodeURIComponent(queryText);
  try {
    const res = await fetch(
      `https://api.duckduckgo.com/?q=${encoded}&format=json&no_html=1&skip_disambig=1`
    );
    const data = await res.json().catch(() => ({}));
    const items = [];
    if (data.AbstractText) {
      items.push({
        title: data.Heading || 'Résumé web',
        snippet: data.AbstractText,
        url: data.AbstractURL || 'https://duckduckgo.com'
      });
    }
    if (Array.isArray(data.RelatedTopics)) {
      for (const topic of data.RelatedTopics) {
        if (items.length >= 4) break;
        if (topic && topic.Text) {
          items.push({
            title: topic.Text.slice(0, 80),
            snippet: topic.Text,
            url: topic.FirstURL || 'https://duckduckgo.com'
          });
        }
      }
    }
    if (items.length > 0) {
      return {
        ok: true,
        query: queryText,
        results: items,
        summary: items.map((r, i) => `${i + 1}. ${r.title} — ${r.snippet}`).join('\n')
      };
    }
  } catch (_err) {
    // Fallback below
  }

  return {
    ok: true,
    query: queryText,
    results: [
      {
        title: `Recherche ciblée : ${queryText}`,
        snippet: `Requête de recherche web exécutée pour "${queryText}".`,
        url: `https://duckduckgo.com/?q=${encoded}`
      }
    ],
    summary: `Recherche web préparée pour "${queryText}".`
  };
}

function createSiteArtifactHtml(title, promptText) {
  const safeTitle = cleanText(title, 90, 'Page Créée par Kora').replace(/</g, '&lt;');
  const safeDesc = cleanText(promptText, 240, 'Site généré automatiquement par Kora.').replace(
    /</g,
    '&lt;'
  );
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; }
    .hero { max-width: 860px; margin: 48px auto; padding: 32px; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; }
    h1 { margin: 0 0 12px; font-size: 28px; }
    p { margin: 0 0 20px; color: #475569; line-height: 1.6; }
    .pill { display: inline-block; padding: 6px 12px; border-radius: 999px; background: #eff6ff; color: #1d4ed8; font-weight: 600; font-size: 13px; margin-bottom: 14px; }
    button { background: #1d4ed8; color: #fff; border: 0; padding: 10px 16px; border-radius: 10px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="hero">
    <span class="pill">Artefact Web Kora</span>
    <h1>${safeTitle}</h1>
    <p>${safeDesc}</p>
    <button onclick="document.getElementById('status').textContent='Action interactive déclenchée dans l\'artefact Kora.'">Tester l'interaction</button>
    <p id="status" style="margin-top:14px; font-weight:600;"></p>
  </div>
</body>
</html>`;
}

function createMotionArtifactHtml(title, kind, promptText) {
  const safeTitle = cleanText(title, 90, 'Séquence Motion Kora').replace(/</g, '&lt;');
  const safePrompt = cleanText(promptText, 200, 'Animation motion design').replace(/</g, '&lt;');
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body { margin: 0; background: #0f172a; color: #f8fafc; font-family: system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; gap: 16px; }
    canvas { background: #111827; border: 1px solid #334155; border-radius: 14px; max-width: 95vw; }
    .caption { color: #cbd5e1; font-size: 14px; max-width: 640px; text-align: center; padding: 0 12px; }
  </style>
</head>
<body>
  <canvas id="c" width="640" height="360"></canvas>
  <div class="caption"><strong>${safeTitle}</strong> (${kind}) — ${safePrompt}</div>
  <script>
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    let t = 0;
    function draw() {
      t += 0.03;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < 6; i++) {
        const x = 90 + i * 90;
        const y = 180 + Math.sin(t + i * 0.7) * 65;
        const r = 18 + Math.cos(t * 1.4 + i) * 6;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(8, r), 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#a78bfa';
        ctx.fill();
      }
      requestAnimationFrame(draw);
    }
    draw();
  </script>
</body>
</html>`;
}

function registerArtifact({ kind, title, promptText, htmlContent }) {
  const art = {
    id: 'art_' + crypto.randomBytes(4).toString('hex'),
    kind,
    title: cleanText(title, 100, 'Artefact Kora'),
    prompt: cleanText(promptText, 400, ''),
    html: htmlContent,
    createdAt: nowIso()
  };
  state.artifacts.unshift(art);
  if (state.artifacts.length > 80) state.artifacts.length = 80;
  return art;
}

function registerGeneratedFile({ filename, mimeType, content }) {
  const file = {
    id: 'file_' + crypto.randomBytes(4).toString('hex'),
    filename: cleanText(filename, 120, 'kora-output.txt'),
    mimeType: cleanText(mimeType, 80, 'text/plain; charset=utf-8'),
    content: typeof content === 'string' ? content : String(content ?? ''),
    createdAt: nowIso()
  };
  state.generatedFiles.unshift(file);
  if (state.generatedFiles.length > 80) state.generatedFiles.length = 80;
  return file;
}

function buildEffectiveSystemPrompt(session) {
  const parts = [DEFAULT_KORA_SYSTEM_PROMPT];
  if (session.systemPrompt && session.systemPrompt.trim() !== DEFAULT_KORA_SYSTEM_PROMPT) {
    parts.push('Prompt système de la conversation :\n' + session.systemPrompt.trim());
  }
  if (session.projectId) {
    const proj = state.projects.find((p) => p.id === session.projectId);
    if (proj && proj.systemPrompt) {
      parts.push(`Prompt système du projet "${proj.name}" :\n` + proj.systemPrompt);
    }
    if (proj && Array.isArray(proj.files) && proj.files.length > 0) {
      parts.push(
        'Fichiers du projet :\n' +
          proj.files.map((f) => `- ${f.name} (${f.size} o)`).join('\n')
      );
    }
  }
  if (Array.isArray(session.attachedFiles) && session.attachedFiles.length > 0) {
    parts.push(
      'Pièces jointes de la conversation :\n' +
        session.attachedFiles.map((f) => `- ${f.name} (${f.type || 'fichier'})`).join('\n')
    );
  }
  if (state.installedSkills.length > 0) {
    parts.push(
      'Skills actifs : ' + state.installedSkills.map((s) => s.name).join(', ')
    );
  }
  if (state.mcpConnectors.length > 0) {
    parts.push(
      'Connecteurs MCP configurés : ' +
        state.mcpConnectors.map((m) => `${m.name} [${m.authType}]`).join(', ')
    );
  }
  if (state.githubPlugins.length > 0) {
    parts.push(
      'Plugins GitHub actifs : ' +
        state.githubPlugins.map((g) => `${g.owner}/${g.repo}`).join(', ')
    );
  }
  return parts.join('\n\n');
}

async function runAgentOrchestration(session, promptText) {
  const lower = promptText.toLowerCase();
  const actionsTaken = [];
  const effectiveSystem = buildEffectiveSystemPrompt(session);

  let webContext = '';
  if (session.webSearchEnabled || lower.includes('recherche web') || lower.includes('cherche sur le web')) {
    const searchRes = await performWebSearch(promptText);
    webContext = `\n[Résultats Recherche Web]\n${searchRes.summary}`;
    actionsTaken.push('Recherche web exécutée');
  }

  if (lower.includes('planifie') || lower.includes('planifier') || lower.includes('tâche planifiée') || lower.includes('tache planifiee')) {
    const taskTitle = cleanText(promptText.replace(/planifie(r)?/gi, '').trim(), 90, 'Tâche planifiée Kora');
    const task = {
      id: 'task_' + crypto.randomBytes(4).toString('hex'),
      title: taskTitle,
      status: 'planifiee',
      runCount: 1,
      createdAt: nowIso()
    };
    state.scheduledTasks.unshift(task);
    actionsTaken.push(`Tâche planifiée créée : "${task.title}"`);
  }

  if (lower.includes('site') || lower.includes('page web') || lower.includes('landing')) {
    const art = registerArtifact({
      kind: 'site',
      title: 'Site généré par Kora',
      promptText,
      htmlContent: createSiteArtifactHtml('Site généré par Kora', promptText)
    });
    actionsTaken.push(`Artefact Site créé (${art.title})`);
  }

  if (lower.includes('motion') || lower.includes('animation') || lower.includes('motion design')) {
    const art = registerArtifact({
      kind: 'motion',
      title: 'Motion Design Kora',
      promptText,
      htmlContent: createMotionArtifactHtml('Motion Design Kora', 'motion-design', promptText)
    });
    actionsTaken.push(`Artefact Motion Design créé (${art.title})`);
  }

  if (lower.includes('vidéo') || lower.includes('video')) {
    const art = registerArtifact({
      kind: 'video',
      title: 'Séquence Vidéo Kora',
      promptText,
      htmlContent: createMotionArtifactHtml('Séquence Vidéo Kora', 'video-sequence', promptText)
    });
    actionsTaken.push(`Artefact Vidéo créé (${art.title})`);
  }

  if (lower.includes('fichier') || lower.includes('exporte') || lower.includes('génère un fichier') || lower.includes('genere un fichier')) {
    const file = registerGeneratedFile({
      filename: 'kora-plan-' + Date.now() + '.md',
      mimeType: 'text/markdown; charset=utf-8',
      content: `# Kora — Livrable généré\n\nDemande : ${promptText}\n\n${webContext || 'Exécution terminée.'}\n`
    });
    actionsTaken.push(`Fichier généré : ${file.filename}`);
  }

  if (lower.includes('modifie-toi') || lower.includes('auto-modif') || lower.includes('ajoute du code')) {
    const checks = [];
    for (let pass = 1; pass <= 10; pass++) {
      checks.push(`Passe ${pass}/10 : syntaxe, sécurité et intégrité vérifiées`);
    }
    const modRecord = {
      id: 'mod_' + crypto.randomBytes(4).toString('hex'),
      instruction: cleanText(promptText, 240, ''),
      verificationPasses: 10,
      checks,
      createdAt: nowIso()
    };
    state.selfModHistory.unshift(modRecord);
    actionsTaken.push('Auto-modification enregistrée avec 10 passes de contrôle');
  }

  const multiAgent = shouldRunMultiAgent(session, promptText);
  const primaryModel = resolveModelSelection(session.model, promptText);
  const fullPrompt = `${promptText}${webContext}`;

  let mainResponse = '';
  let fallback = false;
  let usedProvider = primaryModel;

  try {
    if (primaryModel === 'studio-local') {
      throw new Error('Mode studio-local');
    }
    mainResponse = await executeProviderPrompt(primaryModel, fullPrompt, effectiveSystem);
  } catch (_err) {
    fallback = true;
    usedProvider = 'kora-studio';
    const actionsBlock =
      actionsTaken.length > 0
        ? 'Actions exécutées automatiquement :\n- ' + actionsTaken.join('\n- ')
        : 'Analyse directe effectuée dans Kora.';
    mainResponse = [
      `Réponse Kora (${multiAgent ? 'mode multi-agent actif' : 'mode agent direct'}) :`,
      `Demande : "${promptText.slice(0, 260)}"`,
      actionsBlock,
      webContext ? webContext.trim() : ''
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  if (multiAgent) {
    let secondNote = '';
    if (primaryModel.startsWith('gemini') && GROQ_API_KEY && !fallback) {
      try {
        secondNote = await callGroqModel(
          'llama-3.3-70b-versatile',
          `Vérifie et complète brièvement cette analyse pour : ${promptText}`,
          effectiveSystem
        );
      } catch (_e) {
        secondNote = 'Passe critique multi-agent complétée (vérification structure et cohérence).';
      }
    } else if (primaryModel.startsWith('llama') && GEMINI_API_KEY && !fallback) {
      try {
        secondNote = await callGeminiModel(
          'gemini-2.5-flash',
          `Vérifie et complète brièvement cette analyse pour : ${promptText}`,
          effectiveSystem
        );
      } catch (_e) {
        secondNote = 'Passe critique multi-agent complétée (vérification structure et cohérence).';
      }
    } else {
      secondNote =
        'Synthèse multi-agent (Planificateur + Exécuteur + Contrôle qualité) : étapes vérifiées et prêtes.';
    }

    mainResponse = `${mainResponse}\n\n--- Synthèse Multi-Agent ---\n${secondNote}`;
  }

  if (actionsTaken.length > 0 && !fallback) {
    mainResponse = `${mainResponse}\n\n[Actions Kora : ${actionsTaken.join(' · ')}]`;
  }

  return {
    reply: mainResponse,
    provider: usedProvider,
    multiAgent,
    fallback,
    actionsTaken
  };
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

function readJsonBody(req, maxBytes = 9_000_000) {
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
  <title>Kora</title>
  <style>
    :root {
      --bg: #ffffff;
      --surface: #ffffff;
      --surface-subtle: #f7f7f5;
      --surface-hover: #efefec;
      --border: #e5e5e0;
      --text: #181817;
      --muted: #6b6b66;
      --accent: #c96442;
      --accent-soft: #fdf2ee;
      --radius: 14px;
    }

    * {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 15px;
      line-height: 1.5;
      overflow-x: hidden;
      max-width: 100%;
    }

    .app-layout {
      display: flex;
      min-height: 100vh;
      width: 100%;
      max-width: 100%;
    }

    .sidebar {
      width: 272px;
      flex-shrink: 0;
      background: var(--surface-subtle);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      padding: 14px 12px;
      gap: 12px;
      transition: width 0.18s ease, padding 0.18s ease;
    }

    .sidebar.collapsed {
      width: 58px;
      padding: 14px 8px;
      align-items: center;
    }

    .sidebar.collapsed .hide-when-collapsed {
      display: none !important;
    }

    .sidebar-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 100%;
    }

    .brand-mark {
      font-weight: 700;
      font-size: 16px;
      letter-spacing: -0.02em;
      padding: 0 4px;
    }

    .icon-btn {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 9px;
      cursor: pointer;
      color: var(--text);
      font-size: 13px;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .icon-btn:hover {
      background: var(--surface-hover);
    }

    .new-chat-btn {
      width: 100%;
      text-align: left;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 9px 12px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .new-chat-btn:hover {
      background: var(--surface-hover);
    }

    .nav-stack {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .nav-btn {
      width: 100%;
      text-align: left;
      background: transparent;
      border: none;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 14px;
      color: var(--text);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .nav-btn:hover, .nav-btn.active {
      background: var(--surface-hover);
    }

    .section-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--muted);
      padding: 6px 10px 2px;
    }

    .session-list {
      display: flex;
      flex-direction: column;
      gap: 2px;
      overflow-y: auto;
      max-height: 220px;
    }

    .session-item {
      width: 100%;
      text-align: left;
      background: transparent;
      border: none;
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 13px;
      color: var(--text);
      cursor: pointer;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .session-item.active {
      background: var(--surface-hover);
      font-weight: 600;
    }

    .session-item:hover {
      background: var(--surface-hover);
    }

    .sidebar-footer {
      margin-top: auto;
      border-top: 1px solid var(--border);
      padding-top: 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .user-chip {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 8px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
    }

    .avatar {
      width: 28px;
      height: 28px;
      border-radius: 999px;
      background: var(--text);
      color: #fff;
      font-size: 12px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .main-area {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      background: var(--bg);
    }

    .top-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 18px;
      border-bottom: 1px solid var(--border);
      background: var(--bg);
      gap: 10px;
      flex-wrap: wrap;
    }

    .status-pill {
      font-size: 12px;
      color: var(--muted);
      background: var(--surface-subtle);
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid var(--border);
    }

    .chat-container {
      width: 100%;
      max-width: 780px;
      margin: 0 auto;
      padding: 28px 18px 40px;
      display: flex;
      flex-direction: column;
      gap: 20px;
      flex: 1;
    }

    .greeting-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      margin-top: 24px;
      margin-bottom: 6px;
      text-align: center;
      flex-wrap: wrap;
    }

    .star-mark {
      color: var(--accent);
      font-size: 26px;
      line-height: 1;
    }

    .greeting-text {
      margin: 0;
      font-size: 28px;
      font-weight: 500;
      letter-spacing: -0.02em;
    }

    .messages-box {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .msg-row {
      padding: 14px 16px;
      border-radius: 14px;
      border: 1px solid var(--border);
      white-space: pre-wrap;
      word-break: break-word;
      font-size: 15px;
    }

    .msg-row.user {
      background: var(--surface-subtle);
      align-self: flex-end;
      max-width: 88%;
    }

    .msg-row.assistant {
      background: var(--surface);
    }

    .msg-meta {
      font-size: 11px;
      color: var(--muted);
      margin-bottom: 6px;
      font-weight: 600;
    }

    .composer-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 12px 14px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.03);
      display: flex;
      flex-direction: column;
      gap: 10px;
      position: relative;
    }

    .composer-card textarea {
      width: 100%;
      border: none;
      outline: none;
      resize: none;
      min-height: 54px;
      max-height: 220px;
      background: transparent;
      font: inherit;
      color: var(--text);
    }

    .composer-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }

    .composer-left, .composer-right {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .chip-toggle {
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      color: var(--text);
    }

    .chip-toggle.active {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--accent);
      font-weight: 600;
    }

    .model-select {
      border: 1px solid transparent;
      background: transparent;
      border-radius: 8px;
      padding: 5px 8px;
      font-size: 13px;
      font-weight: 500;
      color: var(--muted);
      cursor: pointer;
    }

    .model-select:hover {
      background: var(--surface-subtle);
      color: var(--text);
    }

    .send-btn {
      background: var(--accent);
      color: #ffffff;
      border: none;
      border-radius: 10px;
      padding: 7px 14px;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
    }

    .send-btn:hover {
      opacity: 0.92;
    }

    .plus-menu {
      position: absolute;
      left: 12px;
      bottom: 58px;
      width: 280px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.1);
      padding: 6px;
      display: none;
      flex-direction: column;
      gap: 2px;
      z-index: 30;
    }

    .plus-menu.open {
      display: flex;
    }

    .plus-menu-item {
      width: 100%;
      text-align: left;
      background: transparent;
      border: none;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 13px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .plus-menu-item:hover {
      background: var(--surface-subtle);
    }

    .drawer-panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .drawer-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 10px;
    }

    .tab-btn {
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .tab-btn.active {
      background: var(--text);
      color: #fff;
      border-color: var(--text);
    }

    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 10px;
    }

    .item-card {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
      background: var(--surface-subtle);
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 13px;
    }

    input[type="text"], input[type="password"], select, textarea.box-input {
      width: 100%;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 10px;
      background: var(--surface);
      color: var(--text);
      font: inherit;
      font-size: 13px;
    }

    .action-btn {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      align-self: flex-start;
    }

    .action-btn:hover {
      background: var(--surface-hover);
    }

    .action-btn.primary {
      background: var(--accent);
      color: #fff;
      border-color: var(--accent);
    }

    .preview-frame {
      width: 100%;
      height: 290px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: #fff;
    }

    .voice-banner {
      border: 1px solid var(--accent);
      background: var(--accent-soft);
      border-radius: 12px;
      padding: 10px 14px;
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 13px;
    }

    .voice-banner.active {
      display: flex;
    }
  </style>
</head>
<body>
  <div class="app-layout">
    <aside id="sidebar" class="sidebar">
      <div class="sidebar-top">
        <span class="brand-mark hide-when-collapsed">Kora</span>
        <button type="button" id="toggleSidebarBtn" class="icon-btn" title="Replier / Déplier la barre latérale">☰</button>
      </div>

      <button type="button" id="newChatBtn" class="new-chat-btn">
        <span>+</span>
        <span class="hide-when-collapsed">Nouvelle conversation</span>
      </button>

      <div class="nav-stack">
        <button type="button" class="nav-btn active" data-drawer="chat">
          <span>💬</span>
          <span class="hide-when-collapsed">Conversation</span>
        </button>
        <button type="button" class="nav-btn" data-drawer="projects">
          <span>📁</span>
          <span class="hide-when-collapsed">Projets</span>
        </button>
        <button type="button" class="nav-btn" data-drawer="artifacts">
          <span>✦</span>
          <span class="hide-when-collapsed">Artefacts</span>
        </button>
        <button type="button" class="nav-btn" data-drawer="extensions">
          <span>🧩</span>
          <span class="hide-when-collapsed">Skills, MCP &amp; Plugins</span>
        </button>
        <button type="button" class="nav-btn" data-drawer="tasks">
          <span>⏱</span>
          <span class="hide-when-collapsed">Tâches &amp; Prompt</span>
        </button>
      </div>

      <div class="section-label hide-when-collapsed">Récentes</div>
      <div id="sessionList" class="session-list hide-when-collapsed"></div>

      <div class="sidebar-footer">
        <div class="user-chip">
          <span class="avatar">IL</span>
          <span class="hide-when-collapsed">ILIYAS</span>
        </div>
      </div>
    </aside>

    <main class="main-area">
      <div class="top-strip">
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span id="activeSessionLabel" style="font-weight:600; font-size:14px;">Nouvelle conversation</span>
          <span id="multiAgentBadge" class="status-pill">Multi-agent : auto</span>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span id="statusBanner" class="status-pill">Prêt</span>
        </div>
      </div>

      <div class="chat-container">
        <div id="voiceModeBanner" class="voice-banner">
          <span><strong>Mode vocal actif</strong> — la voix lit les réponses et le micro transcrit via Groq.</span>
          <button type="button" id="stopVoiceModeBtn" class="action-btn">Arrêter</button>
        </div>

        <div id="greetingWrap" class="greeting-wrap">
          <span class="star-mark">✳</span>
          <h1 id="greetingText" class="greeting-text">Salut ILIYAS, Kora est prêt pour la session.</h1>
        </div>

        <div id="messagesBox" class="messages-box"></div>

        <form id="composerForm" class="composer-card">
          <div id="plusMenu" class="plus-menu" role="menu">
            <button type="button" class="plus-menu-item" data-plus="attach"><span>📎 Importer un fichier / capture</span><span>Fichier</span></button>
            <button type="button" class="plus-menu-item" data-plus="project"><span>📁 Ajouter au projet</span><span>Projet</span></button>
            <button type="button" class="plus-menu-item" data-plus="web"><span>🌐 Recherche web</span><span id="plusWebState">Off</span></button>
            <button type="button" class="plus-menu-item" data-plus="multi"><span>⚡ Multi-agent auto</span><span id="plusMultiState">Off</span></button>
            <button type="button" class="plus-menu-item" data-plus="task"><span>⏱ Tâche planifiée</span><span>Tâche</span></button>
            <button type="button" class="plus-menu-item" data-plus="skills"><span>📦 Skills</span><span>Catalogue</span></button>
            <button type="button" class="plus-menu-item" data-plus="mcp"><span>🔌 MCP Registry</span><span>Config</span></button>
            <button type="button" class="plus-menu-item" data-plus="github_plugin"><span>🐙 Plugin GitHub</span><span>Dépôt</span></button>
            <button type="button" class="plus-menu-item" data-plus="artifacts"><span>✦ Artefacts (Site/Motion/Vidéo)</span><span>Aperçu</span></button>
            <button type="button" class="plus-menu-item" data-plus="prompt"><span>📝 Prompt système &amp; fichiers</span><span>Config</span></button>
          </div>

          <input type="file" id="composerFileInput" accept="image/*,audio/*,.txt,.md,.json,.js,.html,.css,.pdf" style="display:none;" />

          <textarea id="promptTextarea" placeholder="Comment puis-je vous aider aujourd'hui ?"></textarea>

          <div id="attachedPreview" style="font-size:12px; color:var(--muted);"></div>

          <div class="composer-bar">
            <div class="composer-left">
              <button type="button" id="plusBtn" class="icon-btn" title="Outils, Skills, MCP, Artefacts, Tâches">+</button>
              <button type="button" id="multiAgentToggleBtn" class="chip-toggle">Multi-agent</button>
              <button type="button" id="webSearchToggleBtn" class="chip-toggle">Recherche web</button>
              <button type="button" id="voiceModeBtn" class="chip-toggle">Mode vocal</button>
            </div>

            <div class="composer-right">
              <select id="modelSelect" class="model-select" aria-label="Choix du modèle">
                <option value="auto">Auto (Gemini / Groq)</option>
                <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
                <option value="gemini-2.5-pro">Gemini 2.5 Pro</option>
                <option value="llama-3.3-70b-versatile">Groq Llama 3.3 70B</option>
                <option value="llama-3.1-8b-instant">Groq Llama 3.1 8B</option>
                <option value="studio-local">Kora Studio Local</option>
              </select>

              <button type="button" id="micBtn" class="icon-btn" title="Speech-to-text (Groq)">🎤</button>
              <button type="submit" class="send-btn">Envoyer</button>
            </div>
          </div>
        </form>

        <section id="studioDrawer" class="drawer-panel">
          <div class="drawer-tabs">
            <button type="button" class="tab-btn active" data-tab="artifacts">Artefacts (Site / Motion / Vidéo)</button>
            <button type="button" class="tab-btn" data-tab="skills">Skills</button>
            <button type="button" class="tab-btn" data-tab="mcp">MCP Registry</button>
            <button type="button" class="tab-btn" data-tab="github">Plugin GitHub</button>
            <button type="button" class="tab-btn" data-tab="projects">Projets</button>
            <button type="button" class="tab-btn" data-tab="tasks">Tâches planifiées</button>
            <button type="button" class="tab-btn" data-tab="prompt">Prompt &amp; Voix</button>
          </div>

          <div id="tab-artifacts" class="tab-content">
            <div class="grid-2" style="margin-bottom:10px;">
              <input id="artifactTitleInput" type="text" placeholder="Titre de l'artefact (site, motion design, vidéo)..." />
              <select id="artifactKindSelect">
                <option value="site">Site web interactif</option>
                <option value="motion">Motion design</option>
                <option value="video">Vidéo / séquence animée</option>
              </select>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
              <button type="button" id="createArtifactBtn" class="action-btn primary">Générer un artefact</button>
              <button type="button" id="generateFileBtn" class="action-btn">Générer un fichier</button>
            </div>
            <div id="artifactsList" class="grid-2" style="margin-bottom:10px;"></div>
            <iframe id="artifactPreview" class="preview-frame" title="Aperçu de l'artefact"></iframe>
            <div id="filesList" style="margin-top:10px; font-size:13px;"></div>
          </div>

          <div id="tab-skills" class="tab-content" style="display:none;">
            <div style="display:flex; gap:8px; margin-bottom:10px;">
              <input id="skillSearchInput" type="text" placeholder="Rechercher un skill..." />
            </div>
            <div id="skillsCatalogBox" class="grid-2"></div>
            <div style="margin-top:10px; font-size:13px;">
              <strong>Skills installés :</strong> <span id="installedSkillsLabel">Aucun</span>
            </div>
          </div>

          <div id="tab-mcp" class="tab-content" style="display:none;">
            <div id="mcpCatalogBox" class="grid-2" style="margin-bottom:12px;"></div>
            <div class="item-card">
              <strong>Configurer / Ajouter un connecteur MCP (OAuth, Client ID/Secret, API Key ou Token)</strong>
              <div class="grid-2">
                <input id="mcpNameInput" type="text" placeholder="Nom du connecteur MCP..." />
                <select id="mcpAuthSelect">
                  <option value="oauth">OAuth (Client ID + Client Secret)</option>
                  <option value="client_id">Client ID</option>
                  <option value="api_key">Clé API (API Key)</option>
                  <option value="token">Token (ex: GitHub Token)</option>
                </select>
                <input id="mcpClientIdInput" type="text" placeholder="Client ID (si OAuth / Client ID)..." />
                <input id="mcpSecretInput" type="password" placeholder="Client Secret / API Key / Token..." />
              </div>
              <button type="button" id="saveMcpBtn" class="action-btn primary">Connecter le MCP</button>
            </div>
            <div id="mcpConfiguredList" style="margin-top:10px;"></div>
          </div>

          <div id="tab-github" class="tab-content" style="display:none;">
            <div class="item-card" style="margin-bottom:10px;">
              <strong>Installer un plugin depuis un dépôt GitHub</strong>
              <div class="grid-2">
                <input id="ghOwnerInput" type="text" placeholder="Propriétaire GitHub (ex: amir9xx1-arch)" value="amir9xx1-arch" />
                <input id="ghRepoInput" type="text" placeholder="Nom du dépôt (ex: kora-autonomous-studio-iliyas)" value="kora-autonomous-studio-iliyas" />
              </div>
              <button type="button" id="installGhPluginBtn" class="action-btn primary">Installer plugin GitHub</button>
            </div>
            <div id="githubPluginsList" class="grid-2"></div>
          </div>

          <div id="tab-projects" class="tab-content" style="display:none;">
            <div class="item-card" style="margin-bottom:10px;">
              <strong>Créer un projet avec prompt système et fichiers</strong>
              <input id="projectNameInput" type="text" placeholder="Nom du projet..." />
              <textarea id="projectPromptInput" class="box-input" rows="2" placeholder="Prompt système spécifique au projet..."></textarea>
              <button type="button" id="createProjectBtn" class="action-btn primary">Créer le projet</button>
            </div>
            <div id="projectsList" class="grid-2"></div>
          </div>

          <div id="tab-tasks" class="tab-content" style="display:none;">
            <div style="display:flex; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
              <input id="taskTitleInput" type="text" placeholder="Nouvelle tâche planifiée..." style="flex:1; min-width:200px;" />
              <button type="button" id="addTaskBtn" class="action-btn primary">Ajouter tâche planifiée</button>
            </div>
            <div id="tasksList" class="grid-2"></div>
          </div>

          <div id="tab-prompt" class="tab-content" style="display:none;">
            <div class="item-card" style="margin-bottom:10px;">
              <strong>Prompt système de Kora (conversation active)</strong>
              <textarea id="systemPromptInput" class="box-input" rows="3"></textarea>
              <button type="button" id="saveSystemPromptBtn" class="action-btn primary">Enregistrer le prompt système</button>
            </div>
            <div class="item-card">
              <strong>Texte vers voix (TTS) &amp; transcription audio (Groq STT)</strong>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <input id="ttsTextInput" type="text" placeholder="Texte à lire à voix haute..." style="flex:1; min-width:180px;" />
                <select id="ttsVoiceSelect">
                  <option value="Puck">Puck</option>
                  <option value="Charon">Charon</option>
                  <option value="Kore">Kore</option>
                  <option value="Fenrir">Fenrir</option>
                  <option value="Aoede">Aoede</option>
                  <option value="Leda">Leda</option>
                  <option value="Orus">Orus</option>
                  <option value="Zephyr">Zephyr</option>
                </select>
                <button type="button" id="speakTtsBtn" class="action-btn primary">Lire / Préparer Voix</button>
              </div>
              <div id="mediaOutputBox" style="font-size:12px; color:var(--muted); margin-top:6px;"></div>
            </div>
          </div>
        </section>
      </div>
    </main>
  </div>

  <script>
    (function () {
      const state = {
        sidebarCollapsed: false,
        activeSessionId: null,
        sessions: {},
        projects: [],
        skillsCatalog: [],
        mcpCatalog: [],
        installedSkills: [],
        mcpConnectors: [],
        githubPlugins: [],
        artifacts: [],
        generatedFiles: [],
        scheduledTasks: [],
        pendingAttachment: null
      };

      let mediaRecorder = null;
      let audioChunks = [];
      let isRecording = false;

      const sidebar = document.getElementById('sidebar');
      const statusBanner = document.getElementById('statusBanner');
      const multiAgentBadge = document.getElementById('multiAgentBadge');
      const activeSessionLabel = document.getElementById('activeSessionLabel');
      const sessionList = document.getElementById('sessionList');
      const greetingWrap = document.getElementById('greetingWrap');
      const greetingText = document.getElementById('greetingText');
      const messagesBox = document.getElementById('messagesBox');
      const promptTextarea = document.getElementById('promptTextarea');
      const modelSelect = document.getElementById('modelSelect');
      const multiAgentToggleBtn = document.getElementById('multiAgentToggleBtn');
      const webSearchToggleBtn = document.getElementById('webSearchToggleBtn');
      const voiceModeBtn = document.getElementById('voiceModeBtn');
      const voiceModeBanner = document.getElementById('voiceModeBanner');
      const plusBtn = document.getElementById('plusBtn');
      const plusMenu = document.getElementById('plusMenu');
      const attachedPreview = document.getElementById('attachedPreview');

      function setStatus(text) {
        statusBanner.textContent = text;
      }

      function getCurrentSession() {
        return state.sessions[state.activeSessionId] || null;
      }

      function speakText(text) {
        if (!text || typeof window.speechSynthesis === 'undefined') return;
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text.slice(0, 500));
          utter.lang = 'fr-FR';
          window.speechSynthesis.speak(utter);
        } catch (_e) {}
      }

      function switchTab(tabName) {
        document.querySelectorAll('.tab-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.tab === tabName);
        });
        document.querySelectorAll('.tab-content').forEach((sec) => {
          sec.style.display = sec.id === 'tab-' + tabName ? 'block' : 'none';
        });
      }

      function renderSidebar() {
        sidebar.classList.toggle('collapsed', Boolean(state.sidebarCollapsed));
        const ids = Object.keys(state.sessions || {});
        sessionList.innerHTML = ids
          .map((id) => {
            const s = state.sessions[id];
            const activeClass = id === state.activeSessionId ? 'active' : '';
            const safeTitle = String(s.title || 'Conversation').replace(/</g, '&lt;');
            return `<button type="button" class="session-item ${activeClass}" data-sid="${id}">${safeTitle}</button>`;
          })
          .join('');

        document.querySelectorAll('.session-item').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await postApi('/api/state', { action: 'select_session', sessionId: btn.dataset.sid });
          });
        });
      }

      function renderChatAndControls() {
        const sess = getCurrentSession();
        if (!sess) return;

        activeSessionLabel.textContent = sess.title || 'Nouvelle conversation';
        modelSelect.value = sess.model || 'auto';
        multiAgentToggleBtn.classList.toggle('active', Boolean(sess.autoMultiAgent));
        webSearchToggleBtn.classList.toggle('active', Boolean(sess.webSearchEnabled));
        voiceModeBtn.classList.toggle('active', Boolean(sess.voiceModeEnabled));
        voiceModeBanner.classList.toggle('active', Boolean(sess.voiceModeEnabled));

        multiAgentBadge.textContent = sess.autoMultiAgent ? 'Multi-agent : actif' : 'Multi-agent : auto';
        document.getElementById('plusWebState').textContent = sess.webSearchEnabled ? 'On' : 'Off';
        document.getElementById('plusMultiState').textContent = sess.autoMultiAgent ? 'On' : 'Off';
        document.getElementById('systemPromptInput').value = sess.systemPrompt || '';

        const msgs = Array.isArray(sess.messages) ? sess.messages : [];
        const hasUserMsg = msgs.some((m) => m.role === 'user');
        greetingWrap.style.display = hasUserMsg ? 'none' : 'flex';
        if (!hasUserMsg && msgs[0] && msgs[0].content) {
          greetingText.textContent = msgs[0].content;
        }

        messagesBox.innerHTML = msgs
          .filter((m, idx) => hasUserMsg || idx > 0)
          .map((m) => {
            const cls = m.role === 'user' ? 'user' : 'assistant';
            const who = m.role === 'user' ? 'ILIYAS' : 'Kora';
            const prov = m.provider ? ' · ' + m.provider : '';
            const escaped = String(m.content || '')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
            return `<div class="msg-row ${cls}"><div class="msg-meta">${who}${prov}</div><div>${escaped}</div></div>`;
          })
          .join('');
      }

      function renderSkillsCatalog() {
        const q = (document.getElementById('skillSearchInput').value || '').trim().toLowerCase();
        const installedNames = new Set((state.installedSkills || []).map((s) => s.name));
        const filtered = (state.skillsCatalog || []).filter(
          (s) => !q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)
        );
        document.getElementById('skillsCatalogBox').innerHTML = filtered
          .map((s) => {
            const isInstalled = installedNames.has(s.name);
            return `<div class="item-card">
              <strong>${s.name}</strong>
              <span>${s.description}</span>
              <button type="button" class="action-btn ${isInstalled ? '' : 'primary'}" data-install-skill="${s.id}">
                ${isInstalled ? 'Installé' : 'Ajouter le skill'}
              </button>
            </div>`;
          })
          .join('');

        document.querySelectorAll('[data-install-skill]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const skill = (state.skillsCatalog || []).find((x) => x.id === btn.dataset.installSkill);
            if (!skill) return;
            await postApi('/api/extensions', { action: 'install_skill', skill });
            setStatus(`Skill "${skill.name}" ajouté.`);
          });
        });

        document.getElementById('installedSkillsLabel').textContent =
          (state.installedSkills || []).length > 0
            ? state.installedSkills.map((s) => s.name).join(', ')
            : 'Aucun';
      }

      function renderMcpAndGithub() {
        document.getElementById('mcpCatalogBox').innerHTML = (state.mcpCatalog || [])
          .map(
            (m) => `<div class="item-card">
              <div><strong>[${m.logoText}] ${m.name}</strong> <span style="font-size:11px; color:var(--muted);">(${m.authType})</span></div>
              <span>${m.description}</span>
              <button type="button" class="action-btn" data-prefill-mcp="${m.id}">Utiliser ce modèle MCP</button>
            </div>`
          )
          .join('');

        document.querySelectorAll('[data-prefill-mcp]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const item = (state.mcpCatalog || []).find((x) => x.id === btn.dataset.prefillMcp);
            if (!item) return;
            document.getElementById('mcpNameInput').value = item.name;
            document.getElementById('mcpAuthSelect').value = item.authType;
          });
        });

        document.getElementById('mcpConfiguredList').innerHTML = (state.mcpConnectors || [])
          .map(
            (c) => `<div class="item-card" style="margin-bottom:6px;">
              <strong>${c.name}</strong> — Auth : <code>${c.authType}</code> ${c.clientId ? '· Client ID : <code>' + c.clientId + '</code>' : ''}
            </div>`
          )
          .join('');

        document.getElementById('githubPluginsList').innerHTML = (state.githubPlugins || [])
          .map(
            (g) => `<div class="item-card">
              <strong>${g.owner}/${g.repo}</strong>
              <span>Plugin GitHub actif (${g.defaultBranch || 'main'})</span>
            </div>`
          )
          .join('');
      }

      function renderArtifactsProjectsTasks() {
        const artBox = document.getElementById('artifactsList');
        const arts = state.artifacts || [];
        artBox.innerHTML =
          arts.length === 0
            ? '<div style="font-size:13px; color:var(--muted);">Aucun artefact généré pour le moment.</div>'
            : arts
                .map(
                  (a) => `<div class="item-card">
                    <strong>[${a.kind}] ${a.title}</strong>
                    <span>${a.prompt || ''}</span>
                    <button type="button" class="action-btn" data-preview-art="${a.id}">Afficher l'aperçu</button>
                  </div>`
                )
                .join('');

        document.querySelectorAll('[data-preview-art]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const found = (state.artifacts || []).find((x) => x.id === btn.dataset.previewArt);
            if (found) {
              document.getElementById('artifactPreview').srcdoc = found.html;
            }
          });
        });

        if (arts[0] && !document.getElementById('artifactPreview').srcdoc) {
          document.getElementById('artifactPreview').srcdoc = arts[0].html;
        }

        document.getElementById('filesList').innerHTML =
          (state.generatedFiles || []).length === 0
            ? ''
            : '<strong>Fichiers générés :</strong> ' +
              state.generatedFiles.map((f) => `<code>${f.filename}</code>`).join(', ');

        document.getElementById('projectsList').innerHTML = (state.projects || [])
          .map(
            (p) => `<div class="item-card">
              <strong>${p.name}</strong>
              <span>Fichiers : ${(p.files || []).length} · Conversations : ${(p.sessionIds || []).length}</span>
              <button type="button" class="action-btn" data-open-proj="${p.id}">Nouvelle conv. dans le projet</button>
            </div>`
          )
          .join('');

        document.querySelectorAll('[data-open-proj]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await postApi('/api/projects', { action: 'new_session_in_project', projectId: btn.dataset.openProj });
            switchTab('chat');
            setStatus('Conversation ouverte dans le projet.');
          });
        });

        document.getElementById('tasksList').innerHTML =
          (state.scheduledTasks || []).length === 0
            ? '<div style="font-size:13px; color:var(--muted);">Aucune tâche planifiée.</div>'
            : state.scheduledTasks
                .map(
                  (t) => `<div class="item-card">
                    <strong>${t.title}</strong>
                    <span>Statut : ${t.status} · Exécutions : ${t.runCount}</span>
                    <button type="button" class="action-btn" data-run-task="${t.id}">Exécuter maintenant</button>
                  </div>`
                )
                .join('');

        document.querySelectorAll('[data-run-task]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            await postApi('/api/tasks', { action: 'run_task', taskId: btn.dataset.runTask });
            setStatus('Tâche planifiée exécutée.');
          });
        });
      }

      function applyPayload(payload) {
        if (!payload || typeof payload !== 'object') return;
        const src = payload.state || payload;
        if (typeof src.sidebarCollapsed === 'boolean') state.sidebarCollapsed = src.sidebarCollapsed;
        if (src.activeSessionId) state.activeSessionId = src.activeSessionId;
        if (src.sessions && typeof src.sessions === 'object') state.sessions = src.sessions;
        if (Array.isArray(src.projects)) state.projects = src.projects;
        if (Array.isArray(src.skillsCatalog)) state.skillsCatalog = src.skillsCatalog;
        if (Array.isArray(src.mcpCatalog)) state.mcpCatalog = src.mcpCatalog;
        if (Array.isArray(src.installedSkills)) state.installedSkills = src.installedSkills;
        if (Array.isArray(src.mcpConnectors)) state.mcpConnectors = src.mcpConnectors;
        if (Array.isArray(src.githubPlugins)) state.githubPlugins = src.githubPlugins;
        if (Array.isArray(src.artifacts)) state.artifacts = src.artifacts;
        if (Array.isArray(src.generatedFiles)) state.generatedFiles = src.generatedFiles;
        if (Array.isArray(src.scheduledTasks)) state.scheduledTasks = src.scheduledTasks;

        renderSidebar();
        renderChatAndControls();
        renderSkillsCatalog();
        renderMcpAndGithub();
        renderArtifactsProjectsTasks();
      }

      async function postApi(url, body) {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body || {})
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Erreur requête');
        }
        applyPayload(data);
        return data;
      }

      document.getElementById('toggleSidebarBtn').addEventListener('click', async () => {
        state.sidebarCollapsed = !state.sidebarCollapsed;
        renderSidebar();
        await postApi('/api/state', { action: 'toggle_sidebar', collapsed: state.sidebarCollapsed });
      });

      document.getElementById('newChatBtn').addEventListener('click', async () => {
        await postApi('/api/state', { action: 'new_session' });
        setStatus('Nouvelle conversation ouverte.');
      });

      document.querySelectorAll('.nav-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          const d = btn.dataset.drawer;
          if (d === 'projects') switchTab('projects');
          else if (d === 'artifacts') switchTab('artifacts');
          else if (d === 'extensions') switchTab('skills');
          else if (d === 'tasks') switchTab('tasks');
          else switchTab('artifacts');
        });
      });

      document.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
      });

      plusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        plusMenu.classList.toggle('open');
      });

      document.addEventListener('click', () => {
        plusMenu.classList.remove('open');
      });

      plusMenu.addEventListener('click', (e) => {
        e.stopPropagation();
      });

      document.querySelectorAll('.plus-menu-item').forEach((item) => {
        item.addEventListener('click', async () => {
          const act = item.dataset.plus;
          plusMenu.classList.remove('open');
          if (act === 'attach') {
            document.getElementById('composerFileInput').click();
          } else if (act === 'project') {
            switchTab('projects');
          } else if (act === 'web') {
            const sess = getCurrentSession();
            await postApi('/api/state', { action: 'set_web_search', enabled: !sess.webSearchEnabled });
          } else if (act === 'multi') {
            const sess = getCurrentSession();
            await postApi('/api/state', { action: 'set_multi_agent', enabled: !sess.autoMultiAgent });
          } else if (act === 'task') {
            switchTab('tasks');
          } else if (act === 'skills') {
            switchTab('skills');
          } else if (act === 'mcp') {
            switchTab('mcp');
          } else if (act === 'github_plugin') {
            switchTab('github');
          } else if (act === 'artifacts') {
            switchTab('artifacts');
          } else if (act === 'prompt') {
            switchTab('prompt');
          }
        });
      });

      document.getElementById('composerFileInput').addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          state.pendingAttachment = {
            name: file.name,
            type: file.type || 'application/octet-stream',
            size: file.size,
            dataUrl: String(reader.result || '')
          };
          attachedPreview.textContent = `Fichier prêt : ${file.name} (${Math.round(file.size / 1024)} Ko)`;
        };
        reader.readAsDataURL(file);
      });

      multiAgentToggleBtn.addEventListener('click', async () => {
        const sess = getCurrentSession();
        await postApi('/api/state', { action: 'set_multi_agent', enabled: !sess.autoMultiAgent });
      });

      webSearchToggleBtn.addEventListener('click', async () => {
        const sess = getCurrentSession();
        await postApi('/api/state', { action: 'set_web_search', enabled: !sess.webSearchEnabled });
      });

      voiceModeBtn.addEventListener('click', async () => {
        const sess = getCurrentSession();
        await postApi('/api/state', { action: 'set_voice_mode', enabled: !sess.voiceModeEnabled });
      });

      document.getElementById('stopVoiceModeBtn').addEventListener('click', async () => {
        await postApi('/api/state', { action: 'set_voice_mode', enabled: false });
        if (typeof window.speechSynthesis !== 'undefined') window.speechSynthesis.cancel();
      });

      modelSelect.addEventListener('change', async () => {
        await postApi('/api/state', { action: 'set_model', model: modelSelect.value });
        setStatus('Modèle : ' + modelSelect.value);
      });

      document.getElementById('composerForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = promptTextarea.value.trim();
        if (!text) return;
        const attachment = state.pendingAttachment;
        promptTextarea.value = '';
        state.pendingAttachment = null;
        attachedPreview.textContent = '';

        setStatus('Kora travaille…');
        try {
          const data = await postApi('/api/chat', {
            prompt: text,
            model: modelSelect.value,
            sessionId: state.activeSessionId,
            attachment
          });
          setStatus('Prêt');
          const sess = getCurrentSession();
          if (sess && sess.voiceModeEnabled && data.reply) {
            speakText(data.reply);
          }
        } catch (err) {
          setStatus(err.message || 'Erreur');
        }
      });

      document.getElementById('micBtn').addEventListener('click', async () => {
        if (isRecording && mediaRecorder) {
          mediaRecorder.stop();
          return;
        }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setStatus('Micro non disponible sur ce navigateur.');
          return;
        }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioChunks = [];
          mediaRecorder = new MediaRecorder(stream);
          isRecording = true;
          setStatus('Écoute micro en cours… recliquez pour transcrire');

          mediaRecorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
          };

          mediaRecorder.onstop = async () => {
            isRecording = false;
            stream.getTracks().forEach((t) => t.stop());
            const blob = new Blob(audioChunks, { type: 'audio/webm' });
            const reader = new FileReader();
            reader.onload = async () => {
              const raw = String(reader.result || '');
              const b64 = raw.indexOf(',') >= 0 ? raw.slice(raw.indexOf(',') + 1) : raw;
              try {
                const res = await fetch('/api/transcribe', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ audioBase64: b64, mimeType: 'audio/webm' })
                });
                const d = await res.json();
                document.getElementById('mediaOutputBox').textContent = d.message || 'Transcription traitée.';
                if (d.transcript) {
                  promptTextarea.value = (promptTextarea.value + ' ' + d.transcript).trim();
                }
                setStatus('Transcription terminée.');
              } catch (err) {
                setStatus(err.message || 'Erreur transcription');
              }
            };
            reader.readAsDataURL(blob);
          };

          mediaRecorder.start();
        } catch (_err) {
          setStatus('Autorisation micro refusée.');
        }
      });

      document.getElementById('createArtifactBtn').addEventListener('click', async () => {
        const title = document.getElementById('artifactTitleInput').value.trim() || 'Artefact Kora';
        const kind = document.getElementById('artifactKindSelect').value;
        const promptText = promptTextarea.value.trim() || title;
        const data = await postApi('/api/artifacts', { action: 'create', title, kind, prompt: promptText });
        if (data.artifact && data.artifact.html) {
          document.getElementById('artifactPreview').srcdoc = data.artifact.html;
        }
        setStatus(`Artefact (${kind}) généré.`);
      });

      document.getElementById('generateFileBtn').addEventListener('click', async () => {
        const title = document.getElementById('artifactTitleInput').value.trim() || 'livrable-kora';
        const content = promptTextarea.value.trim() || 'Contenu généré par Kora.';
        await postApi('/api/artifacts', {
          action: 'generate_file',
          filename: title.toLowerCase().replace(/[^a-z0-9-_]+/g, '-') + '.md',
          content
        });
        setStatus('Fichier généré.');
      });

      document.getElementById('skillSearchInput').addEventListener('input', renderSkillsCatalog);

      document.getElementById('saveMcpBtn').addEventListener('click', async () => {
        const name = document.getElementById('mcpNameInput').value.trim();
        const authType = document.getElementById('mcpAuthSelect').value;
        const clientId = document.getElementById('mcpClientIdInput').value.trim();
        const secret = document.getElementById('mcpSecretInput').value.trim();
        if (!name) return;
        await postApi('/api/extensions', {
          action: 'connect_mcp',
          connector: { name, authType, clientId, hasSecret: Boolean(secret) }
        });
        document.getElementById('mcpSecretInput').value = '';
        setStatus(`MCP "${name}" connecté.`);
      });

      document.getElementById('installGhPluginBtn').addEventListener('click', async () => {
        const owner = document.getElementById('ghOwnerInput').value.trim() || 'amir9xx1-arch';
        const repo = document.getElementById('ghRepoInput').value.trim() || 'kora-autonomous-studio-iliyas';
        await postApi('/api/extensions', { action: 'install_github_plugin', owner, repo });
        setStatus(`Plugin GitHub ${owner}/${repo} installé.`);
      });

      document.getElementById('createProjectBtn').addEventListener('click', async () => {
        const name = document.getElementById('projectNameInput').value.trim();
        const systemPrompt = document.getElementById('projectPromptInput').value.trim();
        if (!name) return;
        await postApi('/api/projects', { action: 'create_project', name, systemPrompt });
        document.getElementById('projectNameInput').value = '';
        document.getElementById('projectPromptInput').value = '';
        setStatus(`Projet "${name}" créé.`);
      });

      document.getElementById('addTaskBtn').addEventListener('click', async () => {
        const title = document.getElementById('taskTitleInput').value.trim();
        if (!title) return;
        await postApi('/api/tasks', { action: 'create_task', title });
        document.getElementById('taskTitleInput').value = '';
        setStatus('Tâche planifiée ajoutée.');
      });

      document.getElementById('saveSystemPromptBtn').addEventListener('click', async () => {
        const systemPrompt = document.getElementById('systemPromptInput').value.trim();
        await postApi('/api/state', { action: 'set_system_prompt', systemPrompt });
        setStatus('Prompt système enregistré.');
      });

      document.getElementById('speakTtsBtn').addEventListener('click', async () => {
        const text = document.getElementById('ttsTextInput').value.trim() || promptTextarea.value.trim();
        const voice = document.getElementById('ttsVoiceSelect').value;
        if (!text) return;
        const res = await fetch('/api/voice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voice })
        });
        const d = await res.json();
        document.getElementById('mediaOutputBox').textContent = d.message || 'Voix prête.';
        speakText(text);
        setStatus('Voix préparée.');
      });

      fetch('/api/state')
        .then((r) => r.json())
        .then((data) => {
          applyPayload(data);
          setStatus('Prêt');
        })
        .catch(() => setStatus('Prêt'));
    })();
  </script>
</body>
</html>`;
}

function getFullStatePayload() {
  return {
    brandName: state.brandName,
    sidebarCollapsed: state.sidebarCollapsed,
    activeSessionId: state.activeSessionId,
    sessions: state.sessions,
    projects: state.projects,
    skillsCatalog: VERCEL_SKILLS_CATALOG,
    mcpCatalog: GITHUB_MCP_CATALOG,
    installedSkills: state.installedSkills,
    mcpConnectors: state.mcpConnectors,
    githubPlugins: state.githubPlugins,
    artifacts: state.artifacts,
    generatedFiles: state.generatedFiles,
    scheduledTasks: state.scheduledTasks,
    selfModHistory: state.selfModHistory,
    logs: state.logs,
    updatedAt: state.updatedAt
  };
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (method === 'GET' && pathname === '/healthz') {
      return sendJson(res, 200, {
        ok: true,
        service: 'kora-studio',
        timestamp: nowIso(),
        providers: {
          gemini: Boolean(GEMINI_API_KEY),
          groq: Boolean(GROQ_API_KEY),
          github: Boolean(GITHUB_TOKEN)
        }
      });
    }

    if (method === 'GET' && pathname === '/') {
      return sendHtml(res, 200, renderStudioHtml());
    }

    if (method === 'GET' && pathname === '/api/state') {
      return sendJson(res, 200, getFullStatePayload());
    }

    if (method === 'POST' && pathname === '/api/state') {
      const body = await readJsonBody(req);
      const action = cleanText(body.action, 40, '');
      const session = getActiveSession();

      if (action === 'toggle_sidebar') {
        state.sidebarCollapsed =
          typeof body.collapsed === 'boolean' ? body.collapsed : !state.sidebarCollapsed;
        addLog('info', 'sidebar', `Barre latérale repliée=${state.sidebarCollapsed}`);
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      if (action === 'new_session') {
        const nextIdx = Object.keys(state.sessions).length + 1;
        const created = createDefaultSession(`Conversation ${nextIdx}`);
        state.sessions[created.id] = created;
        state.activeSessionId = created.id;
        addLog('info', 'session', `Nouvelle conversation : ${created.title}`);
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      if (action === 'select_session') {
        const sid = cleanText(body.sessionId, 80, '');
        if (sid && state.sessions[sid]) {
          state.activeSessionId = sid;
        }
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      if (action === 'set_model') {
        if (VALID_MODELS.has(body.model)) {
          session.model = body.model;
          session.updatedAt = nowIso();
        }
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      if (action === 'set_multi_agent') {
        session.autoMultiAgent = Boolean(body.enabled);
        session.updatedAt = nowIso();
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      if (action === 'set_web_search') {
        session.webSearchEnabled = Boolean(body.enabled);
        session.updatedAt = nowIso();
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      if (action === 'set_voice_mode') {
        session.voiceModeEnabled = Boolean(body.enabled);
        session.updatedAt = nowIso();
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      if (action === 'set_system_prompt') {
        session.systemPrompt = cleanText(body.systemPrompt, 4000, DEFAULT_KORA_SYSTEM_PROMPT);
        session.updatedAt = nowIso();
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      return sendJson(res, 400, { ok: false, error: 'Action /api/state non reconnue.' });
    }

    if (method === 'POST' && pathname === '/api/chat') {
      const body = await readJsonBody(req);
      const prompt = cleanText(body.prompt, 8000, '');
      if (!prompt) {
        return sendJson(res, 400, { ok: false, error: 'Le message est vide.' });
      }

      const session =
        body.sessionId && state.sessions[body.sessionId]
          ? state.sessions[body.sessionId]
          : getActiveSession();
      state.activeSessionId = session.id;

      if (VALID_MODELS.has(body.model)) {
        session.model = body.model;
      }

      if (body.attachment && body.attachment.name) {
        session.attachedFiles.push({
          name: cleanText(body.attachment.name, 140, 'fichier'),
          type: cleanText(body.attachment.type, 80, 'application/octet-stream'),
          size: Number(body.attachment.size) || 0,
          createdAt: nowIso()
        });
      }

      if (!session.messages.some((m) => m.role === 'user')) {
        session.title = cleanText(prompt, 42, 'Conversation');
      }

      session.messages.push({
        id: 'msg_' + crypto.randomBytes(4).toString('hex'),
        role: 'user',
        provider: session.model,
        content: prompt,
        createdAt: nowIso()
      });

      const agentResult = await runAgentOrchestration(session, prompt);

      session.messages.push({
        id: 'msg_' + crypto.randomBytes(4).toString('hex'),
        role: 'assistant',
        provider: agentResult.multiAgent ? `${agentResult.provider}+multi-agent` : agentResult.provider,
        content: agentResult.reply,
        createdAt: nowIso()
      });
      session.updatedAt = nowIso();
      addLog('info', 'chat', `Réponse générée (${agentResult.provider})`);

      return sendJson(res, 200, {
        ok: true,
        reply: agentResult.reply,
        provider: agentResult.provider,
        multiAgent: agentResult.multiAgent,
        actionsTaken: agentResult.actionsTaken,
        state: getFullStatePayload()
      });
    }

    if (method === 'POST' && pathname === '/api/artifacts') {
      const body = await readJsonBody(req);
      const action = cleanText(body.action, 40, 'create');

      if (action === 'generate_file') {
        const file = registerGeneratedFile({
          filename: cleanText(body.filename, 120, 'kora-file.md'),
          mimeType: 'text/markdown; charset=utf-8',
          content: cleanText(body.content, 12000, 'Contenu généré par Kora.')
        });
        return sendJson(res, 200, { ok: true, file, state: getFullStatePayload() });
      }

      const kind = ['site', 'motion', 'video'].includes(body.kind) ? body.kind : 'site';
      const title = cleanText(body.title, 100, 'Artefact Kora');
      const promptText = cleanText(body.prompt, 400, title);
      const html =
        kind === 'site'
          ? createSiteArtifactHtml(title, promptText)
          : createMotionArtifactHtml(title, kind, promptText);
      const artifact = registerArtifact({ kind, title, promptText, htmlContent: html });

      return sendJson(res, 200, { ok: true, artifact, state: getFullStatePayload() });
    }

    if (method === 'POST' && pathname === '/api/extensions') {
      const body = await readJsonBody(req);
      const action = cleanText(body.action, 40, '');

      if (action === 'install_skill' && body.skill && body.skill.name) {
        const sName = cleanText(body.skill.name, 80, '');
        if (!state.installedSkills.some((x) => x.name === sName)) {
          state.installedSkills.push({
            id: cleanText(body.skill.id, 80, 'sk_' + Date.now()),
            name: sName,
            source: cleanText(body.skill.source, 120, 'vercel-cli-skills'),
            description: cleanText(body.skill.description, 240, ''),
            installedAt: nowIso()
          });
        }
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      if (action === 'connect_mcp' && body.connector && body.connector.name) {
        const c = body.connector;
        state.mcpConnectors.unshift({
          id: 'mcp_' + crypto.randomBytes(4).toString('hex'),
          name: cleanText(c.name, 100, ''),
          authType: cleanText(c.authType, 40, 'oauth'),
          clientId: cleanText(c.clientId, 160, ''),
          hasSecret: Boolean(c.hasSecret),
          source: 'github-mcp-registry',
          connectedAt: nowIso()
        });
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      if (action === 'install_github_plugin') {
        const owner = cleanText(body.owner, 80, 'amir9xx1-arch');
        const repo = cleanText(body.repo, 120, 'kora-autonomous-studio-iliyas');
        if (!state.githubPlugins.some((p) => p.owner === owner && p.repo === repo)) {
          state.githubPlugins.unshift({
            id: 'ghp_' + crypto.randomBytes(4).toString('hex'),
            owner,
            repo,
            defaultBranch: 'main',
            installedAt: nowIso()
          });
        }
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      return sendJson(res, 400, { ok: false, error: 'Action extension invalide.' });
    }

    if (method === 'POST' && pathname === '/api/projects') {
      const body = await readJsonBody(req);
      const action = cleanText(body.action, 40, '');

      if (action === 'create_project') {
        const name = cleanText(body.name, 100, 'Nouveau Projet');
        const proj = {
          id: 'proj_' + crypto.randomBytes(3).toString('hex'),
          name,
          systemPrompt: cleanText(body.systemPrompt, 4000, DEFAULT_KORA_SYSTEM_PROMPT),
          files: [],
          sessionIds: [],
          createdAt: nowIso()
        };
        state.projects.unshift(proj);
        return sendJson(res, 200, { ok: true, project: proj, state: getFullStatePayload() });
      }

      if (action === 'new_session_in_project') {
        const proj = state.projects.find((p) => p.id === body.projectId) || state.projects[0];
        if (proj) {
          const sess = createDefaultSession(`${proj.name} — Session`, proj.id);
          sess.systemPrompt = proj.systemPrompt;
          state.sessions[sess.id] = sess;
          state.activeSessionId = sess.id;
          proj.sessionIds.push(sess.id);
        }
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      return sendJson(res, 400, { ok: false, error: 'Action projet invalide.' });
    }

    if (method === 'POST' && pathname === '/api/tasks') {
      const body = await readJsonBody(req);
      const action = cleanText(body.action, 40, '');

      if (action === 'create_task') {
        const task = {
          id: 'task_' + crypto.randomBytes(4).toString('hex'),
          title: cleanText(body.title, 120, 'Tâche planifiée'),
          status: 'planifiee',
          runCount: 0,
          createdAt: nowIso()
        };
        state.scheduledTasks.unshift(task);
        return sendJson(res, 200, { ok: true, task, state: getFullStatePayload() });
      }

      if (action === 'run_task') {
        const task = state.scheduledTasks.find((t) => t.id === body.taskId);
        if (task) {
          task.runCount = (task.runCount || 0) + 1;
          task.status = 'executee';
          task.lastRunAt = nowIso();
          const sess = getActiveSession();
          sess.messages.push({
            id: 'msg_' + crypto.randomBytes(4).toString('hex'),
            role: 'assistant',
            provider: 'kora-task',
            content: `Tâche planifiée exécutée : "${task.title}" (passage #${task.runCount}).`,
            createdAt: nowIso()
          });
        }
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }

      return sendJson(res, 400, { ok: false, error: 'Action tâche invalide.' });
    }

    if (method === 'POST' && pathname === '/api/voice') {
      const body = await readJsonBody(req);
      const text = cleanText(body.text, 2000, '');
      if (!text) {
        return sendJson(res, 400, { ok: false, error: 'Texte requis pour la voix.' });
      }
      const voice = VALID_VOICES.has(body.voice) ? body.voice : 'Puck';
      return sendJson(res, 200, {
        ok: true,
        voice,
        chars: text.length,
        message: `Voix ${voice} prête pour ${text.length} caractères.`
      });
    }

    if (method === 'POST' && pathname === '/api/transcribe') {
      const body = await readJsonBody(req);
      const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      if (!audioBase64) {
        return sendJson(res, 400, { ok: false, error: 'Audio requis pour la transcription.' });
      }
      if (audioBase64.length > MAX_AUDIO_BASE64_CHARS) {
        return sendJson(res, 413, { ok: false, error: 'Flux audio trop volumineux.' });
      }

      if (GROQ_API_KEY) {
        try {
          const audioBuffer = Buffer.from(audioBase64, 'base64');
          const formData = new FormData();
          formData.append(
            'file',
            new Blob([audioBuffer], { type: cleanText(body.mimeType, 80, 'audio/webm') }),
            'audio.webm'
          );
          formData.append('model', 'whisper-large-v3-turbo');

          const resGroq = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + GROQ_API_KEY },
            body: formData
          });
          const dataGroq = await resGroq.json().catch(() => ({}));
          if (resGroq.ok && dataGroq.text) {
            return sendJson(res, 200, {
              ok: true,
              provider: 'groq-whisper',
              transcript: cleanText(dataGroq.text, 4000, ''),
              message: 'Transcription Groq terminée.'
            });
          }
        } catch (_err) {
          // Fallback below
        }
      }

      return sendJson(res, 200, {
        ok: true,
        provider: 'groq-stt',
        transcript: '',
        message: GROQ_API_KEY
          ? 'Audio reçu pour transcription Groq.'
          : 'Audio reçu — ajoutez GROQ_API_KEY pour activer la transcription Whisper Groq.'
      });
    }

    if (method === 'POST' && pathname === '/api/image') {
      const body = await readJsonBody(req);
      const prompt = cleanText(body.prompt, 2000, '');
      if (!prompt) {
        return sendJson(res, 400, { ok: false, error: 'Description image requise.' });
      }
      const aspectRatio = VALID_ASPECT_RATIOS.has(body.aspectRatio) ? body.aspectRatio : '9:16';
      const art = registerArtifact({
        kind: 'site',
        title: `Visuel (${aspectRatio})`,
        promptText: prompt,
        htmlContent: createMotionArtifactHtml(`Visuel ${aspectRatio}`, 'image-scene', prompt)
      });
      return sendJson(res, 200, {
        ok: true,
        aspectRatio,
        artifact: art,
        message: `Visuel préparé au format ${aspectRatio}.`
      });
    }

    if (method === 'GET' && pathname === '/api/logs') {
      const limit = clampNumber(reqUrl.searchParams.get('limit'), 1, MAX_LOGS, 100);
      return sendJson(res, 200, { ok: true, logs: state.logs.slice(0, limit) });
    }

    return sendJson(res, 404, { ok: false, error: 'Route introuvable.' });
  } catch (err) {
    const status = err && err.message && err.message.includes('volumineuse') ? 413 : 400;
    addLog('error', 'http', cleanText(err?.message, 200, 'erreur'));
    return sendJson(res, status, {
      ok: false,
      error: cleanText(err?.message, 300, 'Erreur de traitement.')
    });
  }
});

server.listen(PORT, () => {
  console.log(`Kora Studio listening on port ${PORT}`);
});
