const crypto = require("crypto");
const express = require("express");
const session = require("express-session");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const ACCESS_CODE = (process.env.STUDIO_ACCESS_CODE || "ILIYAS").trim().toUpperCase();

const MODEL_CATALOG = {
  groq: [
    { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B (Cerveau principal par defaut)", deprecated: false },
    { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B", deprecated: false },
    { id: "qwen/qwen3.8-27b", label: "Qwen3.8 27B", deprecated: false },
    { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile", deprecated: false },
    { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant", deprecated: false },
    { id: "minimaxai/minimax-m2.7", label: "MiniMax M2.7", deprecated: false },
  ],
  gemini: [
    { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash (Relais + Voix/Image)", deprecated: false },
    { id: "gemini-3.1-flash", label: "Gemini 3.1 Flash", deprecated: false },
    { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", deprecated: false },
    { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite", deprecated: false },
    { id: "gemini-4-carbon", label: "Gemini 4 Carbon", deprecated: false },
    { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", deprecated: false },
    { id: "gemini-4-neon", label: "Gemini 4 Neon", deprecated: false },
  ],
};

const CURATED_SKILLS = [
  {
    id: "skill-autonomous-loop",
    name: "Autonomous Tool Executor",
    source: "Kora Built-in",
    description: "Execute une boucle reflexion -> outil -> observation -> synthese.",
  },
  {
    id: "skill-github-pc",
    name: "GitHub Cloud PC & Actions Runner",
    source: "Kora Built-in",
    description: "Cree des depots, installe n'importe quel logiciel Linux (Blender, FFmpeg, Python, etc.) et execute des commandes dans Git.",
  },
  {
    id: "skill-mcp-installer",
    name: "GitHub MCP Importer & OAuth Connector",
    source: "Kora Built-in",
    description: "Telecharge/importe des serveurs MCP sur GitHub et les connecte via Client ID / Secret OAuth.",
  },
  {
    id: "skill-deep-research",
    name: "Deep Research Orchestrator",
    source: "Kora Built-in",
    description: "Decomposition en sous-questions, journal d'etapes et synthese.",
  },
  {
    id: "skill-subagent-swarm",
    name: "Sub-Agent Swarm Builder",
    source: "Kora Built-in",
    description: "Execute des sous-agents specialises en parallele.",
  },
];

const BUILTIN_MCPS = [
  {
    id: "mcp-gmail",
    name: "Gmail / Google Workspace MCP",
    repo: "google-workspace/mcp-gmail",
    service: "Google OAuth",
    brandColor: "#EA4335",
    iconText: "G",
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    defaultScopes: "https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/drive.file",
    description: "Connexion OAuth Google directe avec Client ID et Client Secret.",
  },
  {
    id: "mcp-github",
    name: "GitHub MCP",
    repo: "modelcontextprotocol/servers-github",
    service: "GitHub OAuth",
    brandColor: "#24292F",
    iconText: "GH",
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    defaultScopes: "repo workflow read:user",
    description: "Gerer les depots, fichiers, workflows et imports MCP sur GitHub.",
  },
  {
    id: "mcp-notion",
    name: "Notion MCP",
    repo: "makenotion/notion-mcp-server",
    service: "Notion OAuth",
    brandColor: "#000000",
    iconText: "N",
    authorizeUrl: "https://api.notion.com/v1/oauth/authorize",
    tokenUrl: "https://api.notion.com/v1/oauth/token",
    defaultScopes: "",
    description: "Connexion OAuth Notion generique (Client ID + Client Secret).",
  },
  {
    id: "mcp-slack",
    name: "Slack MCP",
    repo: "modelcontextprotocol/servers-slack",
    service: "Slack OAuth",
    brandColor: "#4A154B",
    iconText: "#",
    authorizeUrl: "https://slack.com/oauth/v2/authorize",
    tokenUrl: "https://slack.com/api/oauth.v2.access",
    defaultScopes: "channels:read chat:write",
    description: "Connexion OAuth Slack generique (Client ID + Client Secret).",
  },
  {
    id: "mcp-elevenlabs",
    name: "ElevenLabs MCP",
    repo: "elevenlabs/elevenlabs-mcp",
    service: "ElevenLabs / OAuth ou Cle",
    brandColor: "#111111",
    iconText: "II",
    authorizeUrl: "",
    tokenUrl: "",
    defaultScopes: "",
    description: "Serveur MCP ElevenLabs (importable sur GitHub + connexion OAuth ou cle).",
  },
];

app.set("trust proxy", 1);

process.on("uncaughtException", (err) => {
  console.error("[FATAL uncaughtException]", err && (err.stack || err.message || err));
});
process.on("unhandledRejection", (reason) => {
  console.error("[FATAL unhandledRejection]", reason);
});

app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    name: "kora.single.sid",
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex"),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  })
);

function requireAuth(req, res, next) {
  if (req.session && req.session.unlocked) return next();
  return res.status(401).json({ ok: false, error: "Verrouille. Code requis : ILIYAS." });
}

function getBaseUrl(req) {
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "https";
  const host = req.headers["x-forwarded-host"] || req.get("host");
  return `${proto}://${host}`;
}

function collectKeysList(sessionVal, envPrefix, singleEnvKey) {
  const keys = [];
  if (Array.isArray(sessionVal)) {
    for (const k of sessionVal) {
      const t = String(k || "").trim();
      if (t && !keys.includes(t)) keys.push(t);
    }
  } else if (typeof sessionVal === "string" && sessionVal.trim()) {
    for (const part of sessionVal.split(/[\n,]+/)) {
      const t = part.trim();
      if (t && !keys.includes(t)) keys.push(t);
    }
  }
  const singleEnv = String(process.env[singleEnvKey] || "").trim();
  if (singleEnv && !keys.includes(singleEnv)) keys.push(singleEnv);
  for (let i = 1; i <= 10; i++) {
    const v = String(process.env[`${envPrefix}_${i}`] || "").trim();
    if (v && !keys.includes(v)) keys.push(v);
  }
  return keys;
}

function getConfig(req) {
  const s = (req.session && req.session.config) || {};
  const groqKeys = collectKeysList(s.groqKeys || s.groqKey, "GROQ_API_KEY", "GROQ_API_KEY");
  const geminiKeys = collectKeysList(s.geminiKeys || s.geminiKey, "GEMINI_API_KEY", "GEMINI_API_KEY");
  return {
    groqKey: groqKeys[0] || "",
    groqKeys,
    geminiKey: geminiKeys[0] || "",
    geminiKeys,
    githubToken: (s.githubToken || process.env.GITHUB_TOKEN || "").trim(),
    githubOwner: (s.githubOwner || process.env.GITHUB_OWNER || "amir9xx1-arch").trim(),
    kaggleUser: (s.kaggleUser || process.env.KAGGLE_USERNAME || "").trim(),
    kaggleKey: (s.kaggleKey || process.env.KAGGLE_KEY || "").trim(),
    kaggleKernelSlug: (s.kaggleKernelSlug || process.env.KAGGLE_KERNEL_SLUG || "amir9xx1-arch/kora-dual-t4-video").trim(),
    renderApiKey: (s.renderApiKey || process.env.RENDER_API_KEY || "").trim(),
    defaultClientId: (s.defaultClientId || process.env.OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "").trim(),
    defaultClientSecret: (s.defaultClientSecret || process.env.OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "").trim(),
    localApiUrl: (s.localApiUrl || process.env.CUSTOM_LOCAL_API_URL || "").trim(),
    localApiKey: (s.localApiKey || process.env.CUSTOM_LOCAL_API_KEY || "").trim(),
  };
}

function isQuotaError(status, message = "") {
  const msg = String(message).toLowerCase();
  return (
    status === 429 ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("tokens")
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGroqText({ apiKey, model, prompt, systemContext = "" }) {
  const effectiveModel = model || "openai/gpt-oss-120b";
  const messages = [];
  if (systemContext) messages.push({ role: "system", content: systemContext });
  messages.push({ role: "user", content: prompt });

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model: effectiveModel, messages }),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error?.message || "Erreur API Groq");
    err.status = res.status;
    throw err;
  }
  const text = data.choices?.[0]?.message?.content || "";
  return { provider: "groq", model: effectiveModel, text };
}

async function callGeminiText({ apiKey, model, prompt, systemContext = "" }) {
  const effectiveModel = model || "gemini-3.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    effectiveModel
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const fullPrompt = systemContext
    ? `Contexte actif:\n${systemContext}\n\nDemande:\n${prompt}`
    : prompt;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: fullPrompt }] }],
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error?.message || "Erreur API Gemini");
    err.status = res.status;
    throw err;
  }
  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text)
      .filter(Boolean)
      .join("\n") || "";
  return { provider: "gemini", model: effectiveModel, text };
}

async function runWithTokenFallbackAndWait({
  cfg,
  preferredProvider = "groq",
  groqModel = "openai/gpt-oss-120b",
  geminiModel = "gemini-3.5-flash",
  prompt,
  systemContext = "",
  waitIfExhausted = true,
}) {
  const groqPool = (cfg.groqKeys && cfg.groqKeys.length ? cfg.groqKeys : (cfg.groqKey ? [cfg.groqKey] : []))
    .map((key, idx) => ({ provider: "groq", key, model: groqModel, keyIndex: idx + 1 }));
  const geminiPool = (cfg.geminiKeys && cfg.geminiKeys.length ? cfg.geminiKeys : (cfg.geminiKey ? [cfg.geminiKey] : []))
    .map((key, idx) => ({ provider: "gemini", key, model: geminiModel, keyIndex: idx + 1 }));

  const available =
    preferredProvider === "gemini"
      ? [...geminiPool, ...groqPool]
      : [...groqPool, ...geminiPool];

  if (available.length === 0) {
    throw new Error("Aucune cle API Groq ou Gemini configuree.");
  }

  let lastQuotaErr = null;
  const fallbackLogs = [];

  for (const entry of available) {
    try {
      const result =
        entry.provider === "groq"
          ? await callGroqText({ apiKey: entry.key, model: entry.model, prompt, systemContext })
          : await callGeminiText({ apiKey: entry.key, model: entry.model, prompt, systemContext });
      return { ...result, keyIndex: entry.keyIndex, fallbackLogs };
    } catch (err) {
      if (isQuotaError(err.status, err.message)) {
        lastQuotaErr = err;
        fallbackLogs.push(
          `Manque de tokens sur ${entry.provider} clé #${entry.keyIndex} (${entry.model}) -> bascule clé/API suivante...`
        );
        continue;
      }
      throw err;
    }
  }

  if (lastQuotaErr && waitIfExhausted) {
    const now = new Date();
    const waitMs = Math.max(1000, Math.min((60 - now.getSeconds()) * 1000 - now.getMilliseconds(), 60000));
    fallbackLogs.push(
      `Toutes les APIs sont saturees. Attente de ${Math.ceil(waitMs / 1000)}s jusqu'a la minute suivante...`
    );
    await sleep(waitMs);

    const retry = available[0];
    const result =
      retry.provider === "groq"
        ? await callGroqText({ apiKey: retry.key, model: retry.model, prompt, systemContext })
        : await callGeminiText({ apiKey: retry.key, model: retry.model, prompt, systemContext });
    return { ...result, fallbackLogs };
  }

  throw lastQuotaErr || new Error("Erreur execution modele.");
}

function ghHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "User-Agent": "Kora-SingleFile-App",
    "Content-Type": "application/json",
  };
}

async function githubCreateRepo({ token, name, description = "Depot cree par Kora Agent", isPrivate = false }) {
  if (!token) throw new Error("GITHUB_TOKEN requis.");
  const cleanName = String(name || "").trim();
  if (!cleanName) throw new Error("Nom du depot requis.");
  const res = await fetch("https://api.github.com/user/repos", {
    method: "POST",
    headers: ghHeaders(token),
    body: JSON.stringify({
      name: cleanName,
      description,
      private: Boolean(isPrivate),
      auto_init: true,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Erreur creation depot GitHub");
  return {
    fullName: data.full_name,
    htmlUrl: data.html_url,
    defaultBranch: data.default_branch || "main",
  };
}

async function githubReadFile({ token, owner = "amir9xx1-arch", repo = "Kora", branch = "main", filePath }) {
  if (!token) throw new Error("GITHUB_TOKEN requis.");
  const cleanPath = String(filePath || "").replace(/^\/+/, "");
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/contents/${cleanPath.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(apiUrl, { headers: ghHeaders(token) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Erreur lecture GitHub");
  const content = Buffer.from(data.content || "", "base64").toString("utf8");
  return { path: cleanPath, sha: data.sha, content };
}

async function githubSaveFile({ token, owner = "amir9xx1-arch", repo = "Kora", branch = "main", filePath, content, message }) {
  if (!token) throw new Error("GITHUB_TOKEN requis.");
  const cleanPath = String(filePath || "").replace(/^\/+/, "");
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/contents/${cleanPath.split("/").map(encodeURIComponent).join("/")}`;

  let sha;
  const existingRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers: ghHeaders(token) });
  if (existingRes.ok) {
    const existingData = await existingRes.json();
    sha = existingData.sha;
  }

  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers: ghHeaders(token),
    body: JSON.stringify({
      message: message || `Kora agent sync: ${cleanPath}`,
      content: Buffer.from(String(content), "utf8").toString("base64"),
      branch,
      ...(sha ? { sha } : {}),
    }),
  });
  const putData = await putRes.json();
  if (!putRes.ok) throw new Error(putData.message || "Erreur ecriture GitHub");
  return { path: cleanPath, commitUrl: putData.commit?.html_url || "" };
}

async function githubTriggerWorkflow({ token, owner = "amir9xx1-arch", repo, workflowFile = "kora-pc-runner.yml", ref = "main", inputs = {} }) {
  if (!token) throw new Error("GITHUB_TOKEN requis.");
  if (!repo) throw new Error("Nom du depot requis.");
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/actions/workflows/${encodeURIComponent(workflowFile)}/dispatches`;

  const res = await fetch(apiUrl, {
    method: "POST",
    headers: ghHeaders(token),
    body: JSON.stringify({ ref, inputs }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || `Erreur declenchement workflow (${res.status})`);
  }
  return {
    ok: true,
    message: `Workflow ${workflowFile} lance sur ${owner}/${repo} (${ref})`,
    actionsUrl: `https://github.com/${owner}/${repo}/actions`,
  };
}


// ================= KAGGLE DUAL T4 GPU VIDEO GENERATOR + GEMINI CONSISTENCY =================
const NIGHTLY_VIDEO_STATE = {
  enabled: false,
  hour: 2,
  minute: 0,
  lastRunDate: "",
  lastRunResult: null,
  activeConfig: null,
};

function kaggleAuthHeader(username, key) {
  return "Basic " + Buffer.from(`${username}:${key}`).toString("base64");
}

function buildDualT4KaggleScript({
  scriptTitle = "Kora Dual-T4 Night Video",
  hfVideoModel = "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers",
  numFrames = 49,
  fps = 16,
  shots = [],
}) {
  const shotsJson = JSON.stringify(shots, null, 2);
  return `# -*- coding: utf-8 -*-
# Kora Autonomous Dual-T4 Video Generator (2 GPUs T4 en parallele + Keyframes Gemini coherents)
import os, json, base64, subprocess
from concurrent.futures import ProcessPoolExecutor

SHOTS = ${shotsJson}
HF_MODEL = ${JSON.stringify(hfVideoModel)}
NUM_FRAMES = ${Number(numFrames) || 49}
FPS = ${Number(fps) || 16}

os.makedirs("keyframes", exist_ok=True)
os.makedirs("clips", exist_ok=True)
os.makedirs("output", exist_ok=True)

# 1. Sauvegarde des images de reference coherentes generees par l'API Gemini (1 image par plan)
for idx, shot in enumerate(SHOTS):
    img_b64 = shot.get("keyframeBase64", "")
    img_path = f"keyframes/plan_{idx:02d}.png"
    if img_b64:
        clean_b64 = img_b64.split(",")[-1]
        with open(img_path, "wb") as f:
            f.write(base64.b64decode(clean_b64))
    shot["image_path"] = img_path

# 2. Worker isole sur un GPU T4 specifique (cuda:0 ou cuda:1)
def render_shot_on_gpu(task):
    gpu_id, shot_idx, shot = task
    os.environ["CUDA_VISIBLE_DEVICES"] = str(gpu_id)
    out_mp4 = f"clips/plan_{shot_idx:02d}_gpu{gpu_id}.mp4"
    prompt = shot.get("prompt", "Cinematic smooth motion, consistent lighting")
    img_path = shot.get("image_path", "")
    print(f"[GPU T4 #{gpu_id}] Generation du plan {shot_idx + 1}: {prompt[:80]}")

    try:
        import torch
        from PIL import Image
        from diffusers import DiffusionPipeline
        from diffusers.utils import export_to_video

        pipe = DiffusionPipeline.from_pretrained(
            HF_MODEL,
            torch_dtype=torch.float16
        ).to("cuda:0")
        pipe.enable_model_cpu_offload()

        kwargs = {
            "prompt": prompt,
            "num_frames": NUM_FRAMES,
            "num_inference_steps": 25,
        }
        if img_path and os.path.exists(img_path):
            kwargs["image"] = Image.open(img_path).convert("RGB").resize((832, 480))

        result = pipe(**kwargs)
        frames = result.frames[0]
        export_to_video(frames, out_mp4, fps=FPS)
    except Exception as e:
        print(f"[GPU T4 #{gpu_id}] Fallback FFmpeg depuis image Gemini suite a: {e}")
        if img_path and os.path.exists(img_path):
            subprocess.run([
                "ffmpeg", "-y", "-loop", "1", "-i", img_path,
                "-c:v", "libx264", "-t", "3", "-pix_fmt", "yuv420p",
                "-vf", "scale=832:480,zoompan=z='min(zoom+0.0015,1.15)':d=75:s=832x480",
                out_mp4
            ], check=False)
    return out_mp4

# 3. Execution simultanee sur les 2 GPU T4 (Plan pair -> GPU 0, Plan impair -> GPU 1)
tasks = [(idx % 2, idx, shot) for idx, shot in enumerate(SHOTS)]
with ProcessPoolExecutor(max_workers=2) as pool:
    clip_paths = list(pool.map(render_shot_on_gpu, tasks))

# 4. Assemblage final de tous les plans en une video coherente
valid_clips = [p for p in clip_paths if p and os.path.exists(p)]
with open("clips/concat_list.txt", "w") as f:
    for c in valid_clips:
        f.write(f"file '{os.path.abspath(c)}'\n")

final_video = "output/kora_night_final.mp4"
if valid_clips:
    subprocess.run([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0",
        "-i", "clips/concat_list.txt", "-c", "copy", final_video
    ], check=False)

with open("output/manifest.json", "w") as f:
    json.dump({"title": ${JSON.stringify(scriptTitle)}, "clips": valid_clips, "final_video": final_video}, f, indent=2)
print("Generation Dual-T4 terminee ->", final_video)
`;
}

async function generateGeminiConsistentKeyframes({ cfg, storyIdea, planCount = 4, styleBible = "" }) {
  if (!cfg.geminiKey) throw new Error("GEMINI_API_KEY requise pour generer les plans et images coherentes.");
  const count = Math.max(2, Math.min(Number(planCount) || 4, 8));

  const planPrompt = `Tu es realisateur IA. Decoupe cette idee de video en exactement ${count} plans consecutifs pour une generation video multi-GPU (2 GPU T4 en parallele).
Idee : "${storyIdea}"
Style impose : "${styleBible || "Cinematographique, meme personnage, meme palette de couleurs, eclairage constant, haute coherence visuelle"}"

Reponds UNIQUEMENT en JSON valide sans balises markdown :
{
  "visualBible": "Description fixe du personnage principal, vetements, decor et lumiere a garder identique sur tous les plans",
  "shots": [
    {
      "index": 1,
      "imagePrompt": "Prompt detaille pour generer l'image cle fixe de ce plan avec exactement la meme apparence que la visualBible",
      "videoMotionPrompt": "Description du mouvement camera et action pour le modele video I2V sur GPU T4"
    }
  ]
}`;

  const planOut = await callGeminiText({
    apiKey: cfg.geminiKey,
    model: "gemini-3.5-flash",
    prompt: planPrompt,
  });

  const rawJson = String(planOut.text || "").match(/\{[\s\S]*\}/);
  let parsed;
  try {
    parsed = JSON.parse(rawJson ? rawJson[0] : planOut.text);
  } catch {
    parsed = {
      visualBible: styleBible || "Style cinematographique coherent, meme sujet et eclairage",
      shots: Array.from({ length: count }, (_, i) => ({
        index: i + 1,
        imagePrompt: `${storyIdea} - Plan ${i + 1}/${count}, ${styleBible || "style cinematographique coherent"}`,
        videoMotionPrompt: `Mouvement fluide plan ${i + 1}, camera stable, haute qualite`,
      })),
    };
  }

  const visualBible = parsed.visualBible || styleBible || "";
  const rawShots = Array.isArray(parsed.shots) ? parsed.shots.slice(0, count) : [];

  const imgUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent?key=${encodeURIComponent(cfg.geminiKey)}`;

  const enrichedShots = [];
  for (let i = 0; i < rawShots.length; i++) {
    const s = rawShots[i];
    const consistentPrompt = `[BIBLE VISUELLE OBLIGATOIRE - NE PAS CHANGER LE PERSONNAGE NI LE STYLE: ${visualBible}] Plan ${i + 1}/${rawShots.length}: ${s.imagePrompt}`;
    let keyframeBase64 = "";
    let keyframeMime = "image/png";
    try {
      const r = await fetch(imgUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: consistentPrompt }] }],
          generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
        }),
      });
      const data = await r.json();
      const inline = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData && p.inlineData.data)?.inlineData;
      if (inline && inline.data) {
        keyframeBase64 = inline.data;
        keyframeMime = inline.mimeType || "image/png";
      }
    } catch (e) {
      console.error("[Gemini Keyframe Error]", e.message);
    }

    enrichedShots.push({
      index: i + 1,
      assignedGpu: i % 2,
      imagePrompt: consistentPrompt,
      prompt: s.videoMotionPrompt || s.imagePrompt,
      keyframeBase64,
      keyframeMime,
      previewUrl: keyframeBase64 ? `data:${keyframeMime};base64,${keyframeBase64}` : "",
    });
  }

  return { visualBible, shots: enrichedShots };
}

async function pushAndRunKaggleKernel({
  cfg,
  kernelSlug,
  title = "Kora Dual-T4 Video Generator",
  pythonCode,
  enableGpu = true,
  enableInternet = true,
}) {
  if (!cfg.kaggleUser || !cfg.kaggleKey) {
    throw new Error("KAGGLE_USERNAME et KAGGLE_KEY requis dans les parametres.");
  }
  const slugFull = String(kernelSlug || cfg.kaggleKernelSlug || `${cfg.kaggleUser}/kora-dual-t4-video`).trim();
  const cleanSlug = slugFull.includes("/") ? slugFull : `${cfg.kaggleUser}/${slugFull}`;

  const payload = {
    id: cleanSlug,
    slug: cleanSlug.split("/")[1],
    newTitle: title,
    text: pythonCode,
    language: "python",
    kernelType: "script",
    isPrivate: true,
    enableGpu: Boolean(enableGpu),
    enableTpu: false,
    enableInternet: Boolean(enableInternet),
    datasetDataSources: [],
    competitionDataSources: [],
    kernelDataSources: [],
    categoryIds: [],
  };

  const res = await fetch("https://www.kaggle.com/api/v1/kernels/push", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: kaggleAuthHeader(cfg.kaggleUser, cfg.kaggleKey),
    },
    body: JSON.stringify(payload),
  });
  const raw = await res.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = { raw };
  }
  if (!res.ok) {
    throw new Error(data.message || data.error || `Erreur API Kaggle (${res.status}): ${raw.slice(0, 300)}`);
  }
  return {
    ok: true,
    kernelSlug: cleanSlug,
    kernelUrl: `https://www.kaggle.com/code/${cleanSlug}`,
    versionNumber: data.versionNumber || null,
    response: data,
  };
}

async function getKaggleKernelStatus({ cfg, kernelSlug }) {
  if (!cfg.kaggleUser || !cfg.kaggleKey) {
    throw new Error("KAGGLE_USERNAME et KAGGLE_KEY requis.");
  }
  const slugFull = String(kernelSlug || cfg.kaggleKernelSlug || `${cfg.kaggleUser}/kora-dual-t4-video`).trim();
  const [userName, slug] = slugFull.includes("/") ? slugFull.split("/") : [cfg.kaggleUser, slugFull];
  const url = `https://www.kaggle.com/api/v1/kernels/status?userName=${encodeURIComponent(userName)}&kernelSlug=${encodeURIComponent(slug)}`;
  const res = await fetch(url, {
    headers: { Authorization: kaggleAuthHeader(cfg.kaggleUser, cfg.kaggleKey) },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Erreur statut Kaggle (${res.status})`);
  return data;
}


// ================= RENDER DEPLOY ENGINE (SOUS-DOMAINE GRATUIT .ONRENDER.COM) =================
async function getRenderOwnerId(renderApiKey) {
  const res = await fetch("https://api.render.com/v1/owners?limit=5", {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${renderApiKey}`,
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `Erreur API Render (${res.status}) lors de la recuperation du compte.`);
  }
  const first = Array.isArray(data) ? data[0] : data.items?.[0] || data[0];
  const owner = first?.owner || first;
  if (!owner || !owner.id) {
    throw new Error("Impossible de trouver l'ownerId Render associe a cette cle API.");
  }
  return owner.id;
}

async function deploySiteToRender({
  cfg,
  siteName,
  serviceType = "static_site",
  repoName = "",
  htmlContent = "",
  filesMap = null,
  buildCommand = "",
  publishPath = ".",
  startCommand = "node server.js",
  branch = "main",
}) {
  if (!cfg.renderApiKey) {
    throw new Error("RENDER_API_KEY requise dans les parametres.");
  }
  if (!cfg.githubToken) {
    throw new Error("GITHUB_TOKEN requis pour heberger les fichiers du site avant publication sur Render.");
  }

  const cleanSlug = String(siteName || `kora-site-${Date.now()}`)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || `kora-site-${Date.now()}`;

  const targetRepo = String(repoName || cleanSlug).trim();
  const ownerLogin = cfg.githubOwner || "amir9xx1-arch";

  let repoFullName = `${ownerLogin}/${targetRepo}`;
  let defaultBranch = branch || "main";
  try {
    const created = await githubCreateRepo({
      token: cfg.githubToken,
      name: targetRepo,
      description: `Site publie sur Render (${cleanSlug}.onrender.com) par Kora`,
      isPrivate: false,
    });
    repoFullName = created.fullName;
    defaultBranch = created.defaultBranch || "main";
  } catch (e) {}

  if (filesMap && typeof filesMap === "object" && Object.keys(filesMap).length > 0) {
    for (const [fPath, fBody] of Object.entries(filesMap)) {
      await githubSaveFile({
        token: cfg.githubToken,
        owner: ownerLogin,
        repo: targetRepo,
        branch: defaultBranch,
        filePath: fPath,
        content: String(fBody),
        message: `Deploy Render: ${fPath}`,
      });
    }
  } else if (String(htmlContent || "").trim()) {
    await githubSaveFile({
      token: cfg.githubToken,
      owner: ownerLogin,
      repo: targetRepo,
      branch: defaultBranch,
      filePath: "index.html",
      content: String(htmlContent),
      message: "Deploy index.html sur Render",
    });
  }

  const ownerId = await getRenderOwnerId(cfg.renderApiKey);
  const repoUrl = `https://github.com/${repoFullName}`;

  const isWeb = serviceType === "web_service";
  const payload = isWeb
    ? {
        type: "web_service",
        name: cleanSlug,
        ownerId,
        repo: repoUrl,
        branch: defaultBranch,
        autoDeploy: "yes",
        serviceDetails: {
          env: "node",
          plan: "free",
          region: "frankfurt",
          envSpecificDetails: {
            buildCommand: buildCommand || "npm install",
            startCommand: startCommand || "node server.js",
          },
        },
      }
    : {
        type: "static_site",
        name: cleanSlug,
        ownerId,
        repo: repoUrl,
        branch: defaultBranch,
        autoDeploy: "yes",
        serviceDetails: {
          buildCommand: buildCommand || "",
          publishPath: publishPath || ".",
        },
      };

  const renderRes = await fetch("https://api.render.com/v1/services", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.renderApiKey}`,
    },
    body: JSON.stringify(payload),
  });
  const renderRaw = await renderRes.text();
  let renderData;
  try {
    renderData = JSON.parse(renderRaw);
  } catch {
    renderData = { raw: renderRaw };
  }

  if (!renderRes.ok) {
    throw new Error(
      renderData.message || renderData.error || `Erreur API Render (${renderRes.status}): ${renderRaw.slice(0, 300)}`
    );
  }

  const svc = renderData.service || renderData;
  const liveUrl = svc.serviceDetails?.url || `https://${cleanSlug}.onrender.com`;

  return {
    ok: true,
    serviceId: svc.id || "",
    name: svc.name || cleanSlug,
    type: isWeb ? "web_service" : "static_site",
    liveUrl,
    dashboardUrl: svc.id ? `https://dashboard.render.com/${isWeb ? "web" : "static"}/${svc.id}` : "https://dashboard.render.com",
    repoUrl,
  };
}

// Importe / telecharge un MCP GitHub dans ton propre depot GitHub (ou cree un depot miroir/config)
async function importMcpToGithub({ token, owner = "amir9xx1-arch", targetRepo = "Kora", sourceRepo, mcpName }) {
  if (!token) throw new Error("GITHUB_TOKEN requis.");
  const cleanSource = String(sourceRepo || "").trim();
  if (!cleanSource.includes("/")) throw new Error("Format sourceRepo invalide (ex: owner/repo).");

  const metaRes = await fetch(`https://api.github.com/repos/${cleanSource}`, { headers: ghHeaders(token) });
  const meta = await metaRes.json();
  if (!metaRes.ok) throw new Error(meta.message || "Depot MCP introuvable sur GitHub.");

  let readmeText = "";
  try {
    const rmRes = await fetch(`https://api.github.com/repos/${cleanSource}/readme`, { headers: ghHeaders(token) });
    if (rmRes.ok) {
      const rmData = await rmRes.json();
      readmeText = Buffer.from(rmData.content || "", "base64").toString("utf8").slice(0, 6000);
    }
  } catch {}

  const safeFolder = String(mcpName || cleanSource.split("/")[1] || "mcp")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-");

  const manifest = {
    name: mcpName || cleanSource,
    sourceRepo: cleanSource,
    cloneUrl: meta.clone_url,
    htmlUrl: meta.html_url,
    defaultBranch: meta.default_branch || "main",
    importedAt: new Date().toISOString(),
  };

  await githubSaveFile({
    token,
    owner,
    repo: targetRepo,
    branch: "main",
    filePath: `mcps/${safeFolder}/mcp-manifest.json`,
    content: JSON.stringify(manifest, null, 2),
    message: `Import MCP ${cleanSource} dans GitHub`,
  });

  if (readmeText) {
    await githubSaveFile({
      token,
      owner,
      repo: targetRepo,
      branch: "main",
      filePath: `mcps/${safeFolder}/README.md`,
      content: readmeText,
      message: `Documentation MCP ${cleanSource}`,
    });
  }

  return {
    ok: true,
    folder: `mcps/${safeFolder}`,
    repoUrl: `https://github.com/${owner}/${targetRepo}/tree/main/mcps/${safeFolder}`,
  };
}

// Configure un environnement PC Cloud universel dans GitHub Actions (Blender, FFmpeg, montage video, Python, Node, etc.)
async function setupCloudPcOnGithub({
  token,
  owner = "amir9xx1-arch",
  repo,
  aptPackages = "blender ffmpeg python3 python3-pip",
  runCommands = "blender --version\nffmpeg -version\npython3 run_job.py",
  scriptFilename = "run_job.py",
  scriptContent = 'print("PC Cloud GitHub pret !")\n',
  artifactPath = "output/",
  isPrivate = false,
}) {
  const created = await githubCreateRepo({
    token,
    name: repo,
    description: "Espace PC Cloud GitHub Actions gere par Kora (Blender, montage, code, IA)",
    isPrivate,
  });

  const cleanApt = String(aptPackages || "").trim();
  const installStep = cleanApt
    ? `      - name: Installer les logiciels (Blender, montage, outils)\n        run: |\n          sudo apt-get update\n          sudo apt-get install -y ${cleanApt}\n`
    : "";

  const commandsBlock = String(runCommands || "echo 'OK'")
    .split("\n")
    .map((line) => `          ${line}`)
    .join("\n");

  const workflowYaml = `name: Kora Cloud PC Runner
on:
  workflow_dispatch:
  push:
    branches: [ main ]
jobs:
  cloud-pc:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Preparer dossier de sortie
        run: mkdir -p output
${installStep}      - name: Executer les commandes PC
        run: |
${commandsBlock}
      - name: Sauvegarder les fichiers generes
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: kora-pc-output
          path: ${artifactPath || "output/"}
`;

  if (scriptFilename && scriptContent) {
    await githubSaveFile({
      token,
      owner,
      repo,
      branch: created.defaultBranch,
      filePath: scriptFilename,
      content: scriptContent,
      message: `Ajout ${scriptFilename}`,
    });
  }

  await githubSaveFile({
    token,
    owner,
    repo,
    branch: created.defaultBranch,
    filePath: ".github/workflows/kora-pc-runner.yml",
    content: workflowYaml,
    message: "Configuration PC Cloud GitHub Actions",
  });

  return {
    repoUrl: created.htmlUrl,
    actionsUrl: `${created.htmlUrl}/actions`,
    codespacesUrl: `https://github.com/codespaces/new?hide_repo_select=true&repo=${encodeURIComponent(created.fullName)}`,
    message: "PC Cloud cree sur GitHub ! Les commandes s'executent dans GitHub Actions et tu peux aussi ouvrir un vrai terminal dans Codespaces.",
  };
}

async function executeAutonomousTool({ req, cfg, toolName, args = {} }) {
  switch (toolName) {
    case "create_github_repo": {
      return await githubCreateRepo({
        token: cfg.githubToken,
        name: args.name,
        description: args.description,
        isPrivate: Boolean(args.isPrivate),
      });
    }
    case "setup_cloud_pc_github": {
      return await setupCloudPcOnGithub({
        token: cfg.githubToken,
        owner: args.owner || cfg.githubOwner || "amir9xx1-arch",
        repo: args.repo || `kora-cloud-pc-${Date.now()}`,
        aptPackages: args.aptPackages || "blender ffmpeg python3 python3-pip",
        runCommands: args.runCommands || "python3 run_job.py",
        scriptFilename: args.scriptFilename || "run_job.py",
        scriptContent: args.scriptContent || 'print("Execution sur GitHub Cloud PC")',
        artifactPath: args.artifactPath || "output/",
        isPrivate: Boolean(args.isPrivate),
      });
    }
    case "trigger_github_workflow": {
      return await githubTriggerWorkflow({
        token: cfg.githubToken,
        owner: args.owner || cfg.githubOwner || "amir9xx1-arch",
        repo: args.repo,
        workflowFile: args.workflowFile || "kora-pc-runner.yml",
        ref: args.ref || "main",
        inputs: args.inputs || {},
      });
    }
    case "import_mcp_to_github": {
      return await importMcpToGithub({
        token: cfg.githubToken,
        owner: args.owner || cfg.githubOwner || "amir9xx1-arch",
        targetRepo: args.targetRepo || "Kora",
        sourceRepo: args.sourceRepo,
        mcpName: args.mcpName,
      });
    }
    case "read_github_file": {
      return await githubReadFile({
        token: cfg.githubToken,
        owner: args.owner || cfg.githubOwner || "amir9xx1-arch",
        repo: args.repo || "Kora",
        branch: args.branch || "main",
        filePath: args.filePath,
      });
    }
    case "save_github_file": {
      return await githubSaveFile({
        token: cfg.githubToken,
        owner: args.owner || cfg.githubOwner || "amir9xx1-arch",
        repo: args.repo || "Kora",
        branch: args.branch || "main",
        filePath: args.filePath,
        content: args.content,
        message: args.message,
      });
    }
    case "call_mcp_endpoint": {
      const url = String(args.endpointUrl || "").trim();
      if (!/^https?:\/\//i.test(url)) throw new Error("URL HTTP/HTTPS invalide.");
      const headers = { "Content-Type": "application/json" };
      if (args.bearerToken) headers.Authorization = `Bearer ${args.bearerToken}`;
      const method = String(args.method || "POST").toUpperCase();
      const r = await fetch(url, {
        method,
        headers,
        ...(method !== "GET" && method !== "HEAD" ? { body: JSON.stringify(args.payload || {}) } : {}),
      });
      const txt = await r.text();
      try {
        return { ok: r.ok, status: r.status, data: JSON.parse(txt) };
      } catch {
        return { ok: r.ok, status: r.status, data: txt.slice(0, 3000) };
      }
    }
    case "call_local_or_kaggle": {
      const url = String(args.url || cfg.localApiUrl || "").trim();
      if (!url) throw new Error("URL locale / Kaggle / Codespaces manquante.");
      const headers = { "Content-Type": "application/json" };
      if (cfg.localApiKey) headers.Authorization = `Bearer ${cfg.localApiKey}`;
      const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(args.payload || {}) });
      const raw = await r.text();
      return { ok: r.ok, status: r.status, raw: raw.slice(0, 3000) };
    }
    case "fetch_webpage": {
      const url = String(args.url || "").trim();
      if (!/^https?:\/\//i.test(url)) throw new Error("URL web invalide.");
      const r = await fetch(url, { headers: { "User-Agent": "Kora-Autonomous-Agent/1.0" } });
      const html = await r.text();
      const plain = html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      return { ok: r.ok, status: r.status, text: plain.slice(0, 3500) };
    }
    case "deploy_site_render": {
      return await deploySiteToRender({
        cfg,
        siteName: args.siteName || args.name || `kora-site-${Date.now()}`,
        serviceType: args.serviceType || "static_site",
        repoName: args.repoName || args.siteName || "",
        htmlContent: args.htmlContent || "",
        filesMap: args.filesMap || null,
        buildCommand: args.buildCommand || "",
        publishPath: args.publishPath || ".",
        startCommand: args.startCommand || "node server.js",
      });
    }
    case "run_kaggle_dual_t4_video": {
      const gen = await generateGeminiConsistentKeyframes({
        cfg,
        storyIdea: args.storyIdea || "Animation cinematographique fluide",
        planCount: args.planCount || 4,
        styleBible: args.styleBible || "",
      });
      const pyScript = buildDualT4KaggleScript({
        scriptTitle: args.title || "Kora Dual-T4 Video",
        hfVideoModel: args.hfVideoModel || "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers",
        shots: gen.shots,
      });
      const pushRes = await pushAndRunKaggleKernel({
        cfg,
        kernelSlug: args.kernelSlug || cfg.kaggleKernelSlug,
        title: args.title || "Kora Dual-T4 Video",
        pythonCode: pyScript,
        enableGpu: true,
        enableInternet: true,
      });
      return {
        ok: true,
        visualBible: gen.visualBible,
        plansCount: gen.shots.length,
        kaggleUrl: pushRes.kernelUrl,
        versionNumber: pushRes.versionNumber,
      };
    }
    case "create_scheduled_task": {
      const tasks = req.session.scheduledTasks || [];
      const newTask = {
        id: `t-${Date.now()}`,
        title: String(args.title || "Tache autonome").trim(),
        schedule: String(args.schedule || "Manuel").trim(),
        prompt: String(args.prompt || "").trim(),
        status: "Planifiee",
      };
      tasks.push(newTask);
      req.session.scheduledTasks = tasks;
      return { ok: true, task: newTask };
    }
    default:
      throw new Error(`Outil inconnu : ${toolName}`);
  }
}

app.post("/api/auth/unlock", (req, res) => {
  const code = String(req.body.code || "").trim().toUpperCase();
  if (!code || code !== ACCESS_CODE) {
    return res.status(403).json({ ok: false, error: "Code invalide. Entrez ILIYAS." });
  }
  req.session.unlocked = true;
  if (!req.session.connectedMcps) req.session.connectedMcps = [];
  if (!req.session.installedSkills) req.session.installedSkills = [...CURATED_SKILLS];
  if (!req.session.scheduledTasks) req.session.scheduledTasks = [];
  return res.json({ ok: true, message: "Espace Kora (ILIYAS) debloque." });
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get("/api/session", (req, res) => {
  if (!req.session || !req.session.unlocked) {
    return res.json({ ok: true, unlocked: false });
  }
  const cfg = getConfig(req);
  return res.json({
    ok: true,
    unlocked: true,
    callbackUrl: `${getBaseUrl(req)}/oauth/callback`,
    models: MODEL_CATALOG,
    connectedMcps: req.session.connectedMcps || [],
    installedSkills: req.session.installedSkills || CURATED_SKILLS,
    scheduledTasks: req.session.scheduledTasks || [],
    hasGroqKey: Boolean(cfg.groqKey),
    hasGeminiKey: Boolean(cfg.geminiKey),
    hasGithubToken: Boolean(cfg.githubToken),
    hasKaggle: Boolean(cfg.kaggleUser && cfg.kaggleKey),
    hasRenderKey: Boolean(cfg.renderApiKey),
    kaggleUser: cfg.kaggleUser,
    kaggleKernelSlug: cfg.kaggleKernelSlug,
    nightlyVideo: NIGHTLY_VIDEO_STATE,
    hasDefaultOAuth: Boolean(cfg.defaultClientId && cfg.defaultClientSecret),
    localApiUrl: cfg.localApiUrl,
  });
});

app.post("/api/config", requireAuth, (req, res) => {
  const b = req.body || {};
  req.session.config = {
    ...(req.session.config || {}),
    ...(typeof b.groqKey === "string" && b.groqKey.trim() ? { groqKey: b.groqKey.trim() } : {}),
    ...(typeof b.geminiKey === "string" && b.geminiKey.trim() ? { geminiKey: b.geminiKey.trim() } : {}),
    ...(typeof b.githubToken === "string" && b.githubToken.trim()
      ? { githubToken: b.githubToken.trim() }
      : {}),
    ...(typeof b.kaggleUser === "string" && b.kaggleUser.trim()
      ? { kaggleUser: b.kaggleUser.trim() }
      : {}),
    ...(typeof b.kaggleKey === "string" && b.kaggleKey.trim()
      ? { kaggleKey: b.kaggleKey.trim() }
      : {}),
    ...(typeof b.kaggleKernelSlug === "string" && b.kaggleKernelSlug.trim()
      ? { kaggleKernelSlug: b.kaggleKernelSlug.trim() }
      : {}),
    ...(typeof b.renderApiKey === "string" && b.renderApiKey.trim()
      ? { renderApiKey: b.renderApiKey.trim() }
      : {}),
    ...(typeof b.defaultClientId === "string" && b.defaultClientId.trim()
      ? { defaultClientId: b.defaultClientId.trim() }
      : {}),
    ...(typeof b.defaultClientSecret === "string" && b.defaultClientSecret.trim()
      ? { defaultClientSecret: b.defaultClientSecret.trim() }
      : {}),
    ...(typeof b.localApiUrl === "string" && b.localApiUrl.trim()
      ? { localApiUrl: b.localApiUrl.trim() }
      : {}),
    ...(typeof b.localApiKey === "string" && b.localApiKey.trim()
      ? { localApiKey: b.localApiKey.trim() }
      : {}),
  };
  return res.json({ ok: true });
});

// ================= VRAI FLUX OAUTH GENERIQUE (ID NORMAL + ID SECRET) =================
app.post("/api/oauth/start", requireAuth, (req, res) => {
  const cfg = getConfig(req);
  const {
    mcpName = "MCP OAuth",
    repo = "",
    authorizeUrl = "",
    tokenUrl = "",
    clientId = "",
    clientSecret = "",
    scopes = "",
    endpointUrl = "",
  } = req.body || {};

  const finalClientId = String(clientId || cfg.defaultClientId || "").trim();
  const finalClientSecret = String(clientSecret || cfg.defaultClientSecret || "").trim();
  const cleanAuthUrl = String(authorizeUrl || "").trim();
  const cleanTokenUrl = String(tokenUrl || "").trim();

  if (!cleanAuthUrl || !cleanTokenUrl) {
    return res.status(400).json({ ok: false, error: "URL OAuth Authorize et Token requises pour ce fournisseur." });
  }
  if (!finalClientId || !finalClientSecret) {
    return res.status(400).json({ ok: false, error: "Client ID (ID normal) et Client Secret (ID secret) requis." });
  }

  const stateToken = crypto.randomBytes(16).toString("hex");
  const redirectUri = `${getBaseUrl(req)}/oauth/callback`;

  req.session.pendingOAuth = {
    state: stateToken,
    mcpName,
    repo,
    authorizeUrl: cleanAuthUrl,
    tokenUrl: cleanTokenUrl,
    clientId: finalClientId,
    clientSecret: finalClientSecret,
    scopes,
    endpointUrl,
    redirectUri,
  };

  const url = new URL(cleanAuthUrl);
  url.searchParams.set("client_id", finalClientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", stateToken);
  if (scopes) url.searchParams.set("scope", scopes);
  if (cleanAuthUrl.includes("accounts.google.com")) {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
  }

  return res.json({ ok: true, authUrl: url.toString(), redirectUri });
});

app.get("/oauth/callback", async (req, res) => {
  try {
    const { code, state, error } = req.query || {};
    if (error) {
      return res.status(400).send(`<h3>Erreur OAuth : ${String(error)}</h3><a href="/">Retour a Kora</a>`);
    }
    const pending = req.session && req.session.pendingOAuth;
    if (!pending || !code || state !== pending.state) {
      return res.status(400).send(`<h3>Session OAuth invalide ou expiree.</h3><a href="/">Retour a Kora</a>`);
    }

    const bodyParams = new URLSearchParams({
      grant_type: "authorization_code",
      code: String(code),
      client_id: pending.clientId,
      client_secret: pending.clientSecret,
      redirect_uri: pending.redirectUri,
    });

    const tokenRes = await fetch(pending.tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: bodyParams.toString(),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || tokenData.error) {
      return res
        .status(400)
        .send(`<h3>Echec echange token OAuth : ${tokenData.error_description || tokenData.error || "Erreur"}</h3><a href="/">Retour a Kora</a>`);
    }

    const list = req.session.connectedMcps || [];
    const filtered = list.filter((x) => x.name !== pending.mcpName);
    filtered.push({
      name: pending.mcpName,
      repo: pending.repo,
      service: "OAuth Connecte",
      brandColor: "#16a34a",
      iconText: "OA",
      accountEmail: "OAuth Verifie",
      endpointUrl: pending.endpointUrl || "",
      accessToken: tokenData.access_token || "",
      refreshToken: tokenData.refresh_token || "",
      connectedAt: new Date().toISOString(),
    });
    req.session.connectedMcps = filtered;
    delete req.session.pendingOAuth;

    return res.redirect("/?oauth=connected");
  } catch (err) {
    return res.status(500).send(`<h3>Erreur serveur OAuth : ${err.message}</h3><a href="/">Retour a Kora</a>`);
  }
});

// ================= MCP SEARCH / IMPORT GITHUB / CONNECT =================
app.get("/api/mcp/search", requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || "").trim().toLowerCase();
    const cfg = getConfig(req);

    const localMatches = BUILTIN_MCPS.filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.service.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
    );

    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "Kora-SingleFile-App",
    };
    if (cfg.githubToken) headers.Authorization = `Bearer ${cfg.githubToken}`;

    const ghUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(
      `${q || "mcp"} mcp server`
    )}&sort=stars&order=desc&per_page=18`;

    let ghItems = [];
    try {
      const ghRes = await fetch(ghUrl, { headers });
      const ghData = await ghRes.json();
      if (ghRes.ok && Array.isArray(ghData.items)) {
        ghItems = ghData.items.map((repo) => ({
          id: `gh-${repo.id}`,
          name: repo.name,
          repo: repo.full_name,
          service: repo.owner?.login || "GitHub",
          brandColor: "#24292F",
          iconText: (repo.name || "M").slice(0, 2).toUpperCase(),
          description: repo.description || "Serveur MCP sur GitHub.",
          stars: repo.stargazers_count,
          html_url: repo.html_url,
          authorizeUrl: "",
          tokenUrl: "",
          defaultScopes: "",
        }));
      }
    } catch {}

    return res.json({
      ok: true,
      items: [...localMatches, ...ghItems],
      connectedMcps: req.session.connectedMcps || [],
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/mcp/import-github", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const { sourceRepo, mcpName, targetRepo = "Kora" } = req.body || {};
    const out = await importMcpToGithub({
      token: cfg.githubToken,
      owner: cfg.githubOwner,
      targetRepo,
      sourceRepo,
      mcpName,
    });
    return res.json(out);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/mcp/connect", requireAuth, (req, res) => {
  const { mcp, accountEmail, clientId, clientSecret, authToken, endpointUrl } = req.body || {};
  if (!mcp || !mcp.name) {
    return res.status(400).json({ ok: false, error: "MCP invalide." });
  }
  const list = req.session.connectedMcps || [];
  const filtered = list.filter((x) => x.name !== mcp.name);
  filtered.push({
    ...mcp,
    accountEmail: accountEmail || "connecte",
    clientId: String(clientId || "").trim(),
    hasClientSecret: Boolean(clientSecret),
    endpointUrl: String(endpointUrl || "").trim(),
    accessToken: String(authToken || "").trim(),
    connectedAt: new Date().toISOString(),
  });
  req.session.connectedMcps = filtered;
  return res.json({ ok: true, connectedMcps: filtered });
});

app.post("/api/mcp/disconnect", requireAuth, (req, res) => {
  const name = String(req.body?.name || "").trim();
  const filtered = (req.session.connectedMcps || []).filter((m) => m.name !== name);
  req.session.connectedMcps = filtered;
  return res.json({ ok: true, connectedMcps: filtered });
});

app.post("/api/mcp/call", requireAuth, async (req, res) => {
  try {
    const { mcpName, endpointUrl, method = "POST", payload = {}, bearerToken = "" } = req.body || {};
    const found = (req.session.connectedMcps || []).find((m) => m.name === mcpName);
    const tokenToUse = bearerToken || (found && found.accessToken) || "";
    const urlToUse = endpointUrl || (found && found.endpointUrl) || "";
    const out = await executeAutonomousTool({
      req,
      cfg: getConfig(req),
      toolName: "call_mcp_endpoint",
      args: { endpointUrl: urlToUse, method, payload, bearerToken: tokenToUse },
    });
    return res.json({ ok: true, mcpName: mcpName || "MCP", result: out });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ================= GITHUB PC CLOUD & REPOS =================
app.post("/api/github/create-repo", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const { name, description, isPrivate = false } = req.body || {};
    const data = await githubCreateRepo({ token: cfg.githubToken, name, description, isPrivate });
    return res.json({ ok: true, ...data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/github/setup-cloud-pc", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const {
      owner = cfg.githubOwner,
      repo = `kora-cloud-pc-${Date.now()}`,
      aptPackages = "blender ffmpeg python3 python3-pip",
      runCommands = "blender --version\nffmpeg -version\npython3 run_job.py",
      scriptFilename = "run_job.py",
      scriptContent = "",
      artifactPath = "output/",
      isPrivate = false,
    } = req.body || {};
    const data = await setupCloudPcOnGithub({
      token: cfg.githubToken,
      owner,
      repo,
      aptPackages,
      runCommands,
      scriptFilename,
      scriptContent,
      artifactPath,
      isPrivate,
    });
    return res.json({ ok: true, ...data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/github/trigger-workflow", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const { owner = cfg.githubOwner, repo, workflowFile = "kora-pc-runner.yml", ref = "main", inputs = {} } = req.body || {};
    const data = await githubTriggerWorkflow({ token: cfg.githubToken, owner, repo, workflowFile, ref, inputs });
    return res.json({ ok: true, ...data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/github/read-file", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const { owner = cfg.githubOwner, repo = "Kora", branch = "main", filePath } = req.body || {};
    const data = await githubReadFile({ token: cfg.githubToken, owner, repo, branch, filePath });
    return res.json({ ok: true, ...data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/github/save-file", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const { owner = cfg.githubOwner, repo = "Kora", branch = "main", filePath, content, message } = req.body || {};
    const data = await githubSaveFile({ token: cfg.githubToken, owner, repo, branch, filePath, content, message });
    return res.json({ ok: true, ...data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ================= AUDIO / IMAGE / AGENTS =================
app.post("/api/groq/transcribe", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    if (!cfg.groqKey) return res.status(400).json({ ok: false, error: "Cle GROQ_API_KEY requise." });
    const { audioBase64, mimeType = "audio/webm", filename = "audio.webm", model = "whisper-large-v3-turbo" } = req.body || {};
    if (!audioBase64) return res.status(400).json({ ok: false, error: "Audio manquant." });
    const clean = String(audioBase64).replace(/^data:[^;]+;base64,/, "");
    const form = new FormData();
    form.append("file", new Blob([Buffer.from(clean, "base64")], { type: mimeType }), filename);
    form.append("model", model);
    const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.groqKey}` },
      body: form,
    });
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ ok: false, error: data.error?.message || "Erreur transcription" });
    return res.json({ ok: true, text: data.text || "", model });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/agent/autonomous", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const {
      goal,
      maxSteps = 4,
      preferredProvider = "groq",
      groqModel = "openai/gpt-oss-120b",
      geminiModel = "gemini-3.5-flash",
      projectContext = "",
      activeSkills = [],
      waitIfExhausted = true,
    } = req.body || {};

    if (!String(goal || "").trim()) {
      return res.status(400).json({ ok: false, error: "Objectif requis." });
    }

    const stepsLimit = Math.max(1, Math.min(Number(maxSteps) || 4, 8));
    const trace = [];
    let historyText = "";

    const connectedMcpsInfo = (req.session.connectedMcps || [])
      .map((m) => `${m.name} (endpoint: ${m.endpointUrl || "aucun"}, token: ${m.accessToken ? "oui" : "non"})`)
      .join(", ");

    const toolsSpec = [
      '1) {"action":"tool","tool":"create_github_repo","args":{"name":"mon-projet","description":"...","isPrivate":false}}',
      '2) {"action":"tool","tool":"setup_cloud_pc_github","args":{"repo":"mon-pc-cloud","aptPackages":"blender ffmpeg python3","runCommands":"blender --version\\npython3 run_job.py","scriptFilename":"run_job.py","scriptContent":"import os\\nprint(os.listdir())"}}',
      '3) {"action":"tool","tool":"trigger_github_workflow","args":{"repo":"mon-pc-cloud","workflowFile":"kora-pc-runner.yml","ref":"main"}}',
      '4) {"action":"tool","tool":"import_mcp_to_github","args":{"sourceRepo":"owner/repo-mcp","mcpName":"Mon MCP","targetRepo":"Kora"}}',
      '5) {"action":"tool","tool":"read_github_file","args":{"repo":"Kora","filePath":"notes.md"}}',
      '6) {"action":"tool","tool":"save_github_file","args":{"repo":"Kora","filePath":"kora-notes.md","content":"..."}}',
      '7) {"action":"tool","tool":"call_mcp_endpoint","args":{"endpointUrl":"https://...","method":"POST","payload":{}}}',
      '8) {"action":"tool","tool":"call_local_or_kaggle","args":{"url":"https://...","payload":{}}}',
      '9) {"action":"tool","tool":"fetch_webpage","args":{"url":"https://..."}}',
      '10) {"action":"tool","tool":"deploy_site_render","args":{"siteName":"mon-site-gratuit","serviceType":"static_site","htmlContent":"<!doctype html><html><body><h1>Mon site</h1></body></html>"}}',
      '11) {"action":"tool","tool":"run_kaggle_dual_t4_video","args":{"storyIdea":"...","planCount":4,"styleBible":"..."}}',
      '12) {"action":"tool","tool":"create_scheduled_task","args":{"title":"...","schedule":"...","prompt":"..."}}',
      '13) {"action":"final","answer":"Reponse finale complete"}',
    ].join("\n");

    const baseCtx = [
      projectContext,
      activeSkills.length ? `Skills actifs: ${activeSkills.join(", ")}` : "",
      connectedMcpsInfo ? `MCP connectes: ${connectedMcpsInfo}` : "",
      `Outils disponibles (reponds UNIQUEMENT par un objet JSON valide sans balises markdown):\n${toolsSpec}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    for (let step = 1; step <= stepsLimit; step++) {
      const prompt = `Objectif utilisateur : "${String(goal).trim()}"\n\nJournal des etapes precedentes :\n${
        historyText || "Aucune etape executee."
      }\n\nChoisis la prochaine action (JSON uniquement).`;

      const modelOut = await runWithTokenFallbackAndWait({
        cfg,
        preferredProvider,
        groqModel,
        geminiModel,
        prompt,
        systemContext: baseCtx,
        waitIfExhausted: Boolean(waitIfExhausted),
      });

      const raw = String(modelOut.text || "").trim();
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      let decision;
      try {
        decision = JSON.parse(jsonMatch ? jsonMatch[0] : raw);
      } catch {
        trace.push({ step, type: "note", content: raw });
        return res.json({ ok: true, finalAnswer: raw, trace });
      }

      if (decision.action === "final") {
        trace.push({ step, type: "final", content: decision.answer || raw });
        return res.json({ ok: true, finalAnswer: decision.answer || raw, trace });
      }

      if (decision.action === "tool" && decision.tool) {
        try {
          const toolResult = await executeAutonomousTool({
            req,
            cfg,
            toolName: decision.tool,
            args: decision.args || {},
          });
          const summary = JSON.stringify(toolResult).slice(0, 1800);
          trace.push({ step, type: "tool", tool: decision.tool, args: decision.args || {}, result: toolResult });
          historyText += `\nEtape ${step} - Outil ${decision.tool} -> ${summary}`;
        } catch (toolErr) {
          trace.push({ step, type: "tool_error", tool: decision.tool, error: toolErr.message });
          historyText += `\nEtape ${step} - Erreur outil ${decision.tool} -> ${toolErr.message}`;
        }
      } else {
        trace.push({ step, type: "final", content: raw });
        return res.json({ ok: true, finalAnswer: raw, trace });
      }
    }

    const summaryOut = await runWithTokenFallbackAndWait({
      cfg,
      preferredProvider,
      groqModel,
      geminiModel,
      prompt: `Objectif : "${String(goal).trim()}". Voici le journal complet :\n${historyText}\n\nRedige la conclusion finale claire.`,
      systemContext: projectContext,
      waitIfExhausted: Boolean(waitIfExhausted),
    });

    trace.push({ step: stepsLimit + 1, type: "final", content: summaryOut.text });
    return res.json({ ok: true, finalAnswer: summaryOut.text, trace });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/agent/chat", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const {
      prompt,
      preferredProvider = "groq",
      groqModel = "openai/gpt-oss-120b",
      geminiModel = "gemini-3.5-flash",
      projectContext = "",
      activeSkills = [],
      waitIfExhausted = true,
    } = req.body || {};

    if (!String(prompt || "").trim()) {
      return res.status(400).json({ ok: false, error: "Message vide." });
    }

    const connectedNames = (req.session.connectedMcps || []).map(
      (m) => `${m.name} (${m.accountEmail})`
    );
    const systemContext = [
      projectContext,
      activeSkills.length ? `Skills actifs : ${activeSkills.join(", ")}` : "",
      connectedNames.length ? `MCP connectes : ${connectedNames.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const out = await runWithTokenFallbackAndWait({
      cfg,
      preferredProvider,
      groqModel,
      geminiModel,
      prompt: String(prompt).trim(),
      systemContext,
      waitIfExhausted: Boolean(waitIfExhausted),
    });

    return res.json({ ok: true, ...out });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/agent/deep-research", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const {
      topic,
      preferredProvider = "groq",
      groqModel = "openai/gpt-oss-120b",
      geminiModel = "gemini-3.5-flash",
      projectContext = "",
      waitIfExhausted = true,
    } = req.body || {};

    if (!String(topic || "").trim()) {
      return res.status(400).json({ ok: false, error: "Sujet requis." });
    }

    const steps = [{ step: 1, title: "Analyse du sujet et decoupage en axes", detail: `Sujet : "${topic}"` }];

    const axes = await runWithTokenFallbackAndWait({
      cfg,
      preferredProvider,
      groqModel,
      geminiModel,
      prompt: `Liste 3 sous-questions techniques courtes pour etudier : "${topic}".`,
      systemContext: projectContext,
      waitIfExhausted: Boolean(waitIfExhausted),
    });

    steps.push({
      step: 2,
      title: `Planification des axes (${axes.provider} · ${axes.model})`,
      detail: axes.text,
      fallbackLogs: axes.fallbackLogs,
    });

    const synthesis = await runWithTokenFallbackAndWait({
      cfg,
      preferredProvider,
      groqModel,
      geminiModel,
      prompt: `Fais une synthese claire, technique et pratique sur "${topic}" en repondant a ces axes :\n${axes.text}`,
      systemContext: projectContext,
      waitIfExhausted: Boolean(waitIfExhausted),
    });

    steps.push({
      step: 3,
      title: `Synthese finale (${synthesis.provider} · ${synthesis.model})`,
      detail: "Rapport consolide pret.",
      fallbackLogs: synthesis.fallbackLogs,
    });

    return res.json({ ok: true, steps, report: synthesis.text });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/agent/spawn-subagents", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const {
      objective,
      count = 3,
      preferredProvider = "groq",
      groqModel = "openai/gpt-oss-120b",
      geminiModel = "gemini-3.5-flash",
      projectContext = "",
      waitIfExhausted = true,
    } = req.body || {};

    const n = Math.max(1, Math.min(Number(count) || 3, 6));
    const tasks = Array.from({ length: n }, (_, i) => ({
      id: `sub-${i + 1}`,
      name: `Sous-Agent #${i + 1}`,
      prompt: `Partie ${i + 1}/${n} de l'objectif : "${objective}". Reponse courte et concrete.`,
    }));

    const subagents = await Promise.all(
      tasks.map(async (t) => {
        const r = await runWithTokenFallbackAndWait({
          cfg,
          preferredProvider,
          groqModel,
          geminiModel,
          prompt: t.prompt,
          systemContext: projectContext,
          waitIfExhausted: Boolean(waitIfExhausted),
        });
        return { ...t, provider: r.provider, model: r.model, output: r.text };
      })
    );

    return res.json({ ok: true, subagents });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/gemini/voice", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    if (!cfg.geminiKey) return res.status(400).json({ ok: false, error: "Cle Gemini requise pour le TTS." });
    const text = String(req.body.text || "").trim();
    const voiceName = String(req.body.voiceName || "Puck").trim();
    const model = String(req.body.model || "gemini-3.8-flash-tts").trim();

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(cfg.geminiKey)}`;

    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
        },
      }),
    });
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ ok: false, error: data.error?.message || "Erreur TTS Gemini" });
    const inline = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData && p.inlineData.data)?.inlineData;
    if (!inline) return res.status(422).json({ ok: false, error: "Aucun audio retourne." });
    const mimeType = inline.mimeType || "audio/wav";
    return res.json({ ok: true, audioUrl: `data:${mimeType};base64,${inline.data}`, mimeType });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/gemini/image", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    if (!cfg.geminiKey) return res.status(400).json({ ok: false, error: "Cle Gemini requise." });
    const prompt = String(req.body.prompt || "").trim();
    const model = String(req.body.model || "gemini-3.1-flash-image").trim();

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(cfg.geminiKey)}`;

    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
      }),
    });
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ ok: false, error: data.error?.message || "Erreur Image" });
    const inline = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData && p.inlineData.data)?.inlineData;
    if (!inline) return res.status(422).json({ ok: false, error: "Aucune image retournee." });
    const mimeType = inline.mimeType || "image/png";
    return res.json({ ok: true, imageUrl: `data:${mimeType};base64,${inline.data}`, mimeType });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/tasks", requireAuth, (req, res) => {
  const { title, schedule, prompt } = req.body || {};
  const tasks = req.session.scheduledTasks || [];
  tasks.push({
    id: `t-${Date.now()}`,
    title: String(title || "Tache").trim(),
    schedule: String(schedule || "Quotidien").trim(),
    prompt: String(prompt || "").trim(),
    status: "Planifiee",
  });
  req.session.scheduledTasks = tasks;
  return res.json({ ok: true, tasks });
});

app.post("/api/tasks/:id/run", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const tasks = req.session.scheduledTasks || [];
    const task = tasks.find((t) => t.id === req.params.id);
    if (!task) return res.status(404).json({ ok: false, error: "Tache introuvable." });
    const out = await runWithTokenFallbackAndWait({ cfg, prompt: task.prompt, waitIfExhausted: true });
    task.lastOutput = out.text;
    task.status = "Executee";
    return res.json({ ok: true, tasks });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/local-call", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const url = String(req.body.url || cfg.localApiUrl || "").trim();
    const payload = req.body.payload || {};
    if (!url) return res.status(400).json({ ok: false, error: "URL locale / Kaggle / Codespaces manquante." });
    const headers = { "Content-Type": "application/json" };
    if (cfg.localApiKey) headers.Authorization = `Bearer ${cfg.localApiKey}`;
    const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
    const raw = await r.text();
    return res.json({ ok: r.ok, status: r.status, raw });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});



// ================= KAGGLE DUAL-T4 VIDEO API & NIGHTLY AUTO-GENERATOR =================
app.post("/api/kaggle/generate-video", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const {
      storyIdea,
      styleBible = "",
      planCount = 4,
      hfVideoModel = "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers",
      kernelSlug = cfg.kaggleKernelSlug,
      saveBackupToGithub = true,
    } = req.body || {};

    if (!String(storyIdea || "").trim()) {
      return res.status(400).json({ ok: false, error: "Decris le sujet/scenario de la video." });
    }

    const gen = await generateGeminiConsistentKeyframes({
      cfg,
      storyIdea: String(storyIdea).trim(),
      planCount: Number(planCount) || 4,
      styleBible: String(styleBible || "").trim(),
    });

    const pythonCode = buildDualT4KaggleScript({
      scriptTitle: `Kora Dual-T4 - ${String(storyIdea).slice(0, 40)}`,
      hfVideoModel,
      shots: gen.shots,
    });

    let githubBackup = null;
    if (saveBackupToGithub && cfg.githubToken) {
      try {
        githubBackup = await githubSaveFile({
          token: cfg.githubToken,
          owner: cfg.githubOwner,
          repo: "Kora",
          filePath: `kaggle-jobs/dual_t4_${Date.now()}.py`,
          content: pythonCode,
          message: "Sauvegarde script Dual-T4 Kaggle",
        });
      } catch {}
    }

    const pushed = await pushAndRunKaggleKernel({
      cfg,
      kernelSlug,
      title: "Kora Dual-T4 Video Generator",
      pythonCode,
      enableGpu: true,
      enableInternet: true,
    });

    return res.json({
      ok: true,
      visualBible: gen.visualBible,
      shots: gen.shots.map((s) => ({
        index: s.index,
        assignedGpu: s.assignedGpu,
        prompt: s.prompt,
        previewUrl: s.previewUrl,
      })),
      kernelUrl: pushed.kernelUrl,
      versionNumber: pushed.versionNumber,
      githubBackup,
      pythonPreview: pythonCode.slice(0, 2200),
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/api/kaggle/status", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const slug = String(req.query.slug || cfg.kaggleKernelSlug || "").trim();
    const st = await getKaggleKernelStatus({ cfg, kernelSlug: slug });
    return res.json({ ok: true, status: st });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/kaggle/nightly-schedule", requireAuth, (req, res) => {
  const cfg = getConfig(req);
  const {
    enabled = true,
    hour = 2,
    minute = 0,
    storyIdea = "",
    styleBible = "",
    planCount = 4,
    hfVideoModel = "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers",
    kernelSlug = cfg.kaggleKernelSlug,
  } = req.body || {};

  NIGHTLY_VIDEO_STATE.enabled = Boolean(enabled);
  NIGHTLY_VIDEO_STATE.hour = Math.max(0, Math.min(23, Number(hour) || 0));
  NIGHTLY_VIDEO_STATE.minute = Math.max(0, Math.min(59, Number(minute) || 0));
  NIGHTLY_VIDEO_STATE.activeConfig = {
    cfg,
    storyIdea: String(storyIdea || "Serie video nocturne autonome Kora").trim(),
    styleBible: String(styleBible || "").trim(),
    planCount: Number(planCount) || 4,
    hfVideoModel,
    kernelSlug,
  };

  return res.json({ ok: true, nightlyVideo: NIGHTLY_VIDEO_STATE });
});

setInterval(async () => {
  try {
    if (!NIGHTLY_VIDEO_STATE.enabled || !NIGHTLY_VIDEO_STATE.activeConfig) return;
    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    if (NIGHTLY_VIDEO_STATE.lastRunDate === todayKey) return;
    if (now.getHours() === NIGHTLY_VIDEO_STATE.hour && now.getMinutes() === NIGHTLY_VIDEO_STATE.minute) {
      NIGHTLY_VIDEO_STATE.lastRunDate = todayKey;
      const ac = NIGHTLY_VIDEO_STATE.activeConfig;
      console.log("[Kora Nightly Dual-T4] Lancement generation nocturne sur Kaggle...");
      const gen = await generateGeminiConsistentKeyframes({
        cfg: ac.cfg,
        storyIdea: ac.storyIdea,
        planCount: ac.planCount,
        styleBible: ac.styleBible,
      });
      const py = buildDualT4KaggleScript({
        scriptTitle: `Kora Nightly ${todayKey}`,
        hfVideoModel: ac.hfVideoModel,
        shots: gen.shots,
      });
      const pushed = await pushAndRunKaggleKernel({
        cfg: ac.cfg,
        kernelSlug: ac.kernelSlug,
        title: `Kora Nightly ${todayKey}`,
        pythonCode: py,
        enableGpu: true,
        enableInternet: true,
      });
      NIGHTLY_VIDEO_STATE.lastRunResult = {
        ranAt: new Date().toISOString(),
        kernelUrl: pushed.kernelUrl,
        plansCount: gen.shots.length,
      };
    }
  } catch (err) {
    console.error("[Kora Nightly Error]", err.message);
    NIGHTLY_VIDEO_STATE.lastRunResult = { error: err.message, ranAt: new Date().toISOString() };
  }
}, 30000);


// ================= RENDER DEPLOYMENT API (SOUS-DOMAINE GRATUIT .ONRENDER.COM) =================
app.post("/api/render/deploy", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const b = req.body || {};
    const out = await deploySiteToRender({
      cfg,
      siteName: b.siteName,
      serviceType: b.serviceType || "static_site",
      repoName: b.repoName || b.siteName,
      htmlContent: b.htmlContent || "",
      filesMap: b.filesMap || null,
      buildCommand: b.buildCommand || "",
      publishPath: b.publishPath || ".",
      startCommand: b.startCommand || "node server.js",
    });
    return res.json(out);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/render/ai-build-and-deploy", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    const {
      siteName,
      prompt,
      preferredProvider = "groq",
      groqModel = "openai/gpt-oss-120b",
      geminiModel = "gemini-3.5-flash",
    } = req.body || {};

    if (!String(prompt || "").trim()) {
      return res.status(400).json({ ok: false, error: "Decris le site web que l'IA doit creer et publier." });
    }

    const gen = await runWithTokenFallbackAndWait({
      cfg,
      preferredProvider,
      groqModel,
      geminiModel,
      prompt: `Genere le code HTML5 complet (avec CSS moderne integre dans <style> et JS dans <script>) d'un site web complet, responsive et pret a etre publie en production pour cette demande : "${String(
        prompt
      ).trim()}". Reponds UNIQUEMENT avec le code HTML brut sans balises markdown \`\`\`html.`,
      waitIfExhausted: true,
    });

    const cleanHtml = String(gen.text || "")
      .replace(/^```html\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    const deployed = await deploySiteToRender({
      cfg,
      siteName: siteName || `kora-ai-${Date.now()}`,
      serviceType: "static_site",
      htmlContent: cleanHtml,
      publishPath: ".",
    });

    return res.json({
      ...deployed,
      generatedHtmlPreview: cleanHtml.slice(0, 1500),
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/api/render/services", requireAuth, async (req, res) => {
  try {
    const cfg = getConfig(req);
    if (!cfg.renderApiKey) return res.status(400).json({ ok: false, error: "RENDER_API_KEY requise." });
    const r = await fetch("https://api.render.com/v1/services?limit=20", {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${cfg.renderApiKey}`,
      },
    });
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ ok: false, error: data.message || "Erreur liste Render" });
    return res.json({ ok: true, services: data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.get("/healthz", (req, res) => {
  res.status(200).json({ ok: true, status: "running", uptime: process.uptime() });
});

app.get("/", (req, res) => {
  res.type("html").send(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kora Autonomous Studio — ILIYAS</title>
  <style>
    :root {
      --bg: #f6f5f0;
      --surface: #ffffff;
      --sidebar: #eceae2;
      --ink: #191816;
      --muted: #5d5951;
      --line: #dcd8ce;
      --accent: #c86442;
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--ink); font-size: 14px; }
    .hidden { display: none !important; }
    .lock { min-height: 100vh; display: grid; place-items: center; padding: 16px; }
    .lock-card { width: 100%; max-width: 380px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 22px; display: flex; flex-direction: column; gap: 10px; }
    .shell { display: grid; grid-template-columns: 260px 1fr; min-height: 100vh; }
    .sidebar { background: var(--sidebar); border-right: 1px solid var(--line); padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .brand { font-weight: 700; display: flex; align-items: center; gap: 8px; }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); }
    .nav-btn { width: 100%; text-align: left; background: transparent; border: 1px solid transparent; padding: 8px 10px; border-radius: 8px; cursor: pointer; font-weight: 500; }
    .nav-btn.active { background: var(--surface); border-color: var(--line); font-weight: 700; }
    .main { display: flex; flex-direction: column; min-width: 0; }
    .topbar { background: var(--surface); border-bottom: 1px solid var(--line); padding: 10px 16px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .title { font-weight: 700; margin-right: auto; }
    .view { display: none; padding: 16px; }
    .view.active { display: block; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px; }
    .panel { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .panel h2 { margin: 0; font-size: 16px; }
    .muted { color: var(--muted); font-size: 12px; margin: 0; }
    input, textarea, select { width: 100%; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); font-family: inherit; }
    button { padding: 8px 12px; border-radius: 8px; border: 1px solid transparent; font-weight: 600; cursor: pointer; }
    .btn-primary { background: var(--accent); color: #fff; }
    .btn-secondary { background: var(--sidebar); color: var(--ink); border-color: var(--line); }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .chat-box { min-height: 200px; max-height: 340px; overflow-y: auto; background: var(--bg); border: 1px solid var(--line); border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
    .msg { background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; white-space: pre-wrap; }
    .msg.user { background: var(--sidebar); }
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
    .card-item { border: 1px solid var(--line); border-radius: 10px; padding: 12px; background: var(--bg); display: flex; flex-direction: column; gap: 8px; }
    .logo-badge { width: 34px; height: 34px; border-radius: 8px; color: #fff; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.55); display: grid; place-items: center; padding: 16px; z-index: 50; }
    .modal-card { width: 100%; max-width: 540px; background: #18181b; color: #f4f4f5; border: 1px solid #3f3f46; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 10px; max-height: 92vh; overflow-y: auto; }
    .modal-card input, .modal-card select { background: #27272a; color: #f4f4f5; border-color: #3f3f46; }
    .err { color: #dc2626; font-size: 12px; }
    .ok { color: #16a34a; font-size: 12px; }
    @media (max-width: 820px) { .shell { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div id="lock-view" class="lock">
    <div class="lock-card">
      <div class="brand"><span class="dot"></span> Kora Autonomous Studio</div>
      <p class="muted">Entrez le code <strong>ILIYAS</strong> pour ouvrir l'application.</p>
      <form id="unlock-form">
        <input id="code-input" type="text" placeholder="Code : ILIYAS" required />
        <button class="btn-primary" type="submit">Deverrouiller</button>
      </form>
      <div id="unlock-err" class="err"></div>
    </div>
  </div>

  <div id="app-view" class="shell hidden">
    <aside class="sidebar">
      <div class="brand"><span class="dot"></span> Kora · ILIYAS</div>
      <div class="card-item">
        <strong>Fichier projet lie</strong>
        <input id="proj-file" type="file" />
        <textarea id="proj-ctx" rows="2" placeholder="Contexte ajoute avant chaque reponse..."></textarea>
      </div>
      <button class="nav-btn active" data-tab="agent" type="button">Agent Autonome & Chat</button>
      <button class="nav-btn" data-tab="github-lab" type="button">PC Cloud Git (Logiciels & Montage)</button>
      <button class="nav-btn" data-tab="mcp" type="button">MCP GitHub & Connexion OAuth</button>
      <button class="nav-btn" data-tab="skills" type="button">Skills & Sous-Agents</button>
      <button class="nav-btn" data-tab="render-deploy" type="button">Publier Site Render (.onrender.com)</button>
      <button class="nav-btn" data-tab="kaggle-video" type="button">Video IA Kaggle (2x GPU T4)</button>
      <button class="nav-btn" data-tab="media" type="button">Voix Gemini (TTS) & Images</button>
      <button class="nav-btn" data-tab="tasks" type="button">Taches Planifiees</button>
      <button class="nav-btn" data-tab="settings" type="button">Cles API & ID Normal / Secret</button>
      <button id="lock-btn" class="btn-secondary" type="button" style="margin-top:auto">Verrouiller</button>
    </aside>

    <main class="main">
      <header class="topbar">
        <div id="top-title" class="title">Agent Autonome & Chat</div>
        <select id="provider-sel">
          <option value="groq" selected>Groq (Cerveau principal)</option>
          <option value="gemini">Gemini (Relais)</option>
        </select>
        <select id="groq-model-sel">
          <option value="openai/gpt-oss-120b" selected>openai/gpt-oss-120b (Defaut)</option>
          <option value="openai/gpt-oss-20b">openai/gpt-oss-20b</option>
          <option value="qwen/qwen3.8-27b">qwen/qwen3.8-27b</option>
          <option value="llama-3.3-70b-versatile">llama-3.3-70b-versatile</option>
        </select>
        <select id="gemini-model-sel">
          <option value="gemini-3.5-flash" selected>gemini-3.5-flash</option>
          <option value="gemini-3.1-flash">gemini-3.1-flash</option>
          <option value="gemini-3.8-flash">gemini-3.8-flash</option>
          <option value="gemini-4-carbon">gemini-4-carbon</option>
        </select>
      </header>

      <section id="tab-agent" class="view active">
        <div class="grid-2">
          <div class="panel">
            <h2>Boucle Agent Autonome (GPT-OSS 120B en premier)</h2>
            <p class="muted">Peut creer un PC Cloud dans GitHub (Blender, FFmpeg, montage, Python), importer un MCP dans GitHub, ou executer des outils.</p>
            <form id="auto-form" class="row">
              <input id="auto-goal" type="text" placeholder="Ex: Cree un espace PC Git avec Blender et FFmpeg et lance un script..." required />
              <input id="auto-steps" type="number" min="1" max="8" value="4" style="width:74px" />
              <button class="btn-primary" type="submit">Executer</button>
            </form>
            <div id="auto-trace" class="cards"></div>
            <div id="auto-final" class="msg"></div>
          </div>

          <div class="panel">
            <h2>Chat Agent IA & Recherche</h2>
            <label class="row"><input id="wait-min" type="checkbox" checked /> <span class="muted">Basculer vers Gemini ou attendre la minute suivante si manque de tokens</span></label>
            <div id="chat-log" class="chat-box">
              <div class="msg"><strong>Kora (GPT-OSS 120B)</strong> : Pret.</div>
            </div>
            <form id="chat-form" class="row">
              <input id="chat-input" type="text" placeholder="Ecris ta demande..." required />
              <button class="btn-primary" type="submit">Envoyer</button>
            </form>
            <form id="dr-form" class="row">
              <input id="dr-topic" type="text" placeholder="Sujet de recherche approfondie..." required />
              <button class="btn-secondary" type="submit">Recherche</button>
            </form>
            <div id="dr-report" class="msg"></div>
          </div>
        </div>
      </section>

      <section id="tab-github-lab" class="view">
        <div class="grid-2">
          <div class="panel">
            <h2>Espace PC Cloud dans Git (Blender, Montage, N'importe quel logiciel)</h2>
            <p class="muted">Cree un depot GitHub configure comme un PC Ubuntu : installe n'importe quel paquet/logiciel Linux, execute tes commandes et recupere les fichiers generes.</p>
            <div class="row">
              <input id="pc-owner" type="text" value="amir9xx1-arch" placeholder="Owner GitHub" style="max-width:150px" />
              <input id="pc-repo" type="text" value="kora-cloud-pc" placeholder="Nom du depot PC" />
            </div>
            <label class="muted">Logiciels Linux a installer (ex: blender ffmpeg kdenlive python3-pip imagemagick) :</label>
            <input id="pc-apt" type="text" value="blender ffmpeg python3 python3-pip" />
            <label class="muted">Commandes a executer dans le PC Git :</label>
            <textarea id="pc-cmds" rows="3">blender --version
ffmpeg -version
python3 run_job.py</textarea>
            <div class="row">
              <input id="pc-file" type="text" value="run_job.py" placeholder="Fichier script" style="max-width:160px" />
              <input id="pc-out" type="text" value="output/" placeholder="Dossier/fichier de sortie" />
            </div>
            <textarea id="pc-code" rows="4" placeholder="Code du script (Python, Blender bpy, montage FFmpeg, etc.)...">import os
os.makedirs("output", exist_ok=True)
with open("output/resultat.txt", "w") as f:
    f.write("Execution reussie sur GitHub Cloud PC !")
print("Termine !")</textarea>
            <div class="row">
              <button id="pc-setup-btn" class="btn-primary" type="button">Creer le PC Git & Lancer</button>
              <button id="pc-run-btn" class="btn-secondary" type="button">Relancer les commandes</button>
            </div>
            <div id="pc-status" class="msg"></div>
          </div>

          <div class="panel">
            <h2>Creer un Depot & Fichiers GitHub</h2>
            <div class="row">
              <input id="new-repo-name" type="text" placeholder="Nom du depot a creer" />
              <button id="create-repo-btn" class="btn-primary" type="button">Creer Depot</button>
            </div>
            <hr style="border:none;border-top:1px solid var(--line);width:100%" />
            <div class="row">
              <input id="gh-owner" type="text" value="amir9xx1-arch" placeholder="Owner" style="max-width:130px" />
              <input id="gh-repo" type="text" value="Kora" placeholder="Repo" style="max-width:130px" />
              <input id="gh-path" type="text" value="kora-memory.json" placeholder="Fichier" />
            </div>
            <textarea id="gh-content" rows="6" placeholder="Contenu a lire ou sauvegarder sur GitHub..."></textarea>
            <div class="row">
              <button id="gh-read-btn" class="btn-secondary" type="button">Lire</button>
              <button id="gh-save-btn" class="btn-primary" type="button">Sauvegarder</button>
            </div>
            <div id="gh-status" class="ok"></div>
          </div>
        </div>
      </section>

      <section id="tab-mcp" class="view">
        <div class="panel">
          <h2>Importer des MCP sur Git & Se Connecter via OAuth</h2>
          <p class="muted">1) Cherche n'importe quel MCP (Google, GitHub, Notion, Slack, ElevenLabs, Blender...). 2) Telecharge-le dans ton GitHub en 1 clic. 3) Connecte-toi via OAuth avec ton ID normal (Client ID) et ton ID secret (Client Secret).</p>
          <div class="msg"><strong>URI de redirection OAuth a autoriser :</strong> <code id="oauth-cb-display">chargement...</code></div>
          <form id="mcp-search-form" class="row">
            <input id="mcp-q" type="text" placeholder="Chercher n'importe quel MCP sur GitHub..." />
            <button class="btn-primary" type="submit">Chercher MCP</button>
          </form>
          <h3>MCP Connectes (<span id="mcp-count">0</span>)</h3>
          <div id="connected-mcp-list" class="cards"></div>
          <h3>Appeler un MCP Connecte</h3>
          <form id="mcp-call-form" class="row">
            <input id="mcp-url" type="text" placeholder="https://mon-mcp.example.com/rpc" />
            <input id="mcp-payload" type="text" value='{"tool":"ping","args":{}}' />
            <button class="btn-secondary" type="submit">Executer</button>
          </form>
          <pre id="mcp-call-out" class="msg"></pre>
          <h3>Resultats MCP (Telecharger sur Git / Connecter OAuth)</h3>
          <div id="mcp-results" class="cards"></div>
        </div>
      </section>

      <section id="tab-skills" class="view">
        <div class="grid-2">
          <div class="panel">
            <h2>Skills actifs</h2>
            <div id="skills-list" class="cards"></div>
          </div>
          <div class="panel">
            <h2>Sous-Agents (GPT-OSS 120B)</h2>
            <form id="sub-form" class="row">
              <input id="sub-obj" type="text" placeholder="Objectif a decouper..." required />
              <input id="sub-count" type="number" min="1" max="6" value="3" style="width:80px" />
              <button class="btn-primary" type="submit">Lancer</button>
            </form>
            <div id="sub-out" class="cards"></div>
          </div>
        </div>
      </section>

      
      
      <section id="tab-render-deploy" class="view">
        <div class="grid-2">
          <div class="panel">
            <h2>Creer & Publier un Site par IA sur Render (Gratuit)</h2>
            <p class="muted">Decris ton site : Kora genere le code complet, le sauvegarde sur GitHub et le publie en ligne sur <strong>https://ton-sous-domaine.onrender.com</strong>.</p>
            <input id="rnd-ai-name" type="text" placeholder="Sous-domaine souhaite (ex: mon-super-site -> mon-super-site.onrender.com)" />
            <textarea id="rnd-ai-prompt" rows="4" placeholder="Ex: Cree un site vitrine moderne sombre avec animations pour mon agence IA, bouton contact et tarifs..."></textarea>
            <button id="rnd-ai-btn" class="btn-primary" type="button">Generer le site avec l'IA & Publier sur Render</button>
            <div id="rnd-ai-status" class="msg"></div>
          </div>

          <div class="panel">
            <h2>Publier un Code HTML ou un Projet Web sur Render</h2>
            <div class="row">
              <input id="rnd-name" type="text" placeholder="Sous-domaine (ex: kora-app-demo)" />
              <select id="rnd-type" style="max-width:190px">
                <option value="static_site" selected>Site Statique (HTML/CSS/JS - Gratuit)</option>
                <option value="web_service">Web Service Node.js (Gratuit)</option>
              </select>
            </div>
            <textarea id="rnd-html" rows="6" placeholder="Colle ton code index.html ici (ou laisse vide si le depot GitHub existe deja)..."><!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><title>Site Kora</title></head>
<body style="font-family:sans-serif;text-align:center;padding:60px">
  <h1>Site publie automatiquement par Kora sur Render !</h1>
</body>
</html></textarea>
            <div class="row">
              <button id="rnd-deploy-btn" class="btn-primary" type="button">Publier sur .onrender.com</button>
              <button id="rnd-list-btn" class="btn-secondary" type="button">Mes sites Render</button>
            </div>
            <div id="rnd-status" class="msg"></div>
            <div id="rnd-list" class="cards"></div>
          </div>
        </div>
      </section>

      <section id="tab-kaggle-video" class="view">
        <div class="grid-2">
          <div class="panel">
            <h2>Generateur Video IA sur Kaggle (2x GPU T4 en parallele)</h2>
            <p class="muted">1) Gemini decoupe l'histoire en plans et genere <strong>1 image cle coherente par plan</strong> (meme personnage/style). 2) L'API Kaggle lance le script sur <strong>2 GPU T4 simultanement</strong> (GPU 0 = plans pairs, GPU 1 = plans impairs) puis assemble la video finale.</p>
            <input id="kv-idea" type="text" placeholder="Ex: Un coureur minimaliste s'entraine sous la pluie la nuit puis gagne la course..." />
            <input id="kv-bible" type="text" placeholder="Bible visuelle fixe (ex: Personnage veste noire, style anime cinematographique neon bleu)" />
            <div class="row">
              <select id="kv-plans" style="max-width:170px">
                <option value="2">2 plans (1 par T4)</option>
                <option value="4" selected>4 plans (2 par T4)</option>
                <option value="6">6 plans (3 par T4)</option>
              </select>
              <input id="kv-model" type="text" value="Wan-AI/Wan2.1-I2V-14B-480P-Diffusers" placeholder="Modele video Image-to-Video" />
            </div>
            <div class="row">
              <button id="kv-run-btn" class="btn-primary" type="button">Generer Images Gemini & Lancer 2x T4 Kaggle</button>
              <button id="kv-status-btn" class="btn-secondary" type="button">Verifier statut Kaggle</button>
            </div>
            <div id="kv-status" class="msg"></div>
            <div id="kv-shots" class="cards"></div>
          </div>

          <div class="panel">
            <h2>Mode Nuit Autonome (Generation video pendant la nuit)</h2>
            <p class="muted">Programme Kora pour generer automatiquement les images coherentes Gemini et pousser le job video Dual-T4 sur Kaggle chaque nuit pendant que tu dors.</p>
            <div class="row">
              <label class="row"><input id="kv-night-on" type="checkbox" /> <strong>Activer la generation nocturne</strong></label>
              <input id="kv-night-hour" type="number" min="0" max="23" value="2" style="width:75px" title="Heure (0-23)" />
              <span>h</span>
              <input id="kv-night-min" type="number" min="0" max="59" value="0" style="width:75px" title="Minute" />
            </div>
            <input id="kv-night-idea" type="text" placeholder="Theme des videos generees chaque nuit..." />
            <button id="kv-night-save" class="btn-primary" type="button">Enregistrer le planning de nuit</button>
            <div id="kv-night-status" class="msg"></div>
          </div>
        </div>
      </section>

      <section id="tab-media" class="view">
        <div class="grid-2">
          <div class="panel">
            <h2>Voix / Text-to-Speech (API Gemini)</h2>
            <form id="voice-form" class="panel" style="padding:0;border:none">
              <input id="voice-text" type="text" placeholder="Texte a lire en voix Gemini..." required />
              <div class="row">
                <select id="voice-name">
                  <option value="Puck">Puck</option>
                  <option value="Charon">Charon</option>
                  <option value="Kore">Kore</option>
                </select>
                <button class="btn-primary" type="submit">Generer audio</button>
              </div>
            </form>
            <div id="voice-res"></div>
          </div>

          <div class="panel">
            <h2>Transcription Audio -> Texte (Groq Whisper)</h2>
            <input id="st-file" type="file" accept="audio/*" />
            <textarea id="st-base64" rows="2" placeholder="Base64 audio..."></textarea>
            <button id="st-btn" class="btn-secondary" type="button">Transcrire l'audio</button>
            <div id="st-out" class="msg"></div>
            <hr style="border:none;border-top:1px solid var(--line);width:100%" />
            <h2>Image (API Gemini)</h2>
            <form id="img-form" class="row">
              <input id="img-promp
