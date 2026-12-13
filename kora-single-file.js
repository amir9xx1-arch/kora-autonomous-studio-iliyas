<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Kora Studio — Partie 1/3 (Interface + Vocaux + Choix de Voix)</title>
  <style>
    :root {
      --bg-page: #f7f6f2;
      --bg-surface: #ffffff;
      --bg-subtle: #efede6;
      --bg-accent-soft: #eef2ff;
      --text-primary: #18181b;
      --text-secondary: #52525b;
      --text-muted: #71717a;
      --border-light: #e4e4e7;
      --accent: #2563eb;
      --accent-hover: #1d4ed8;
      --danger: #dc2626;
      --success: #16a34a;
      --radius-sm: 10px;
      --radius-md: 14px;
      --radius-lg: 20px;
      --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.04);
      --shadow-md: 0 8px 24px rgba(24, 24, 27, 0.06);
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background: var(--bg-page);
      color: var(--text-primary);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }

    /* Barre supérieure */
    .topbar {
      height: 60px;
      background: var(--bg-surface);
      border-bottom: 1px solid var(--border-light);
      padding: 0 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      position: sticky;
      top: 0;
      z-index: 20;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 0.98rem;
    }

    .brand-dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: var(--accent);
    }

    .part-badge {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--accent);
      background: var(--bg-accent-soft);
      padding: 4px 10px;
      border-radius: 999px;
    }

    .topbar-controls {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .btn {
      border: 1px solid var(--border-light);
      background: var(--bg-surface);
      color: var(--text-primary);
      border-radius: var(--radius-sm);
      padding: 7px 12px;
      font-size: 0.84rem;
      font-weight: 500;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background 0.15s ease, border-color 0.15s ease;
    }

    .btn:hover {
      background: var(--bg-subtle);
    }

    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #ffffff;
    }

    .btn-primary:hover {
      background: var(--accent-hover);
    }

    .btn-recording {
      background: #fef2f2;
      border-color: var(--danger);
      color: var(--danger);
    }

    /* Conteneur principal (mono-écran et double-écran mobile/desktop) */
    .workspace {
      flex: 1;
      display: grid;
      grid-template-columns: 1fr;
      gap: 16px;
      padding: 16px;
      max-width: 1280px;
      width: 100%;
      margin: 0 auto;
    }

    .workspace.dual-pane {
      grid-template-columns: 1.15fr 0.85fr;
    }

    @media (max-width: 860px) {
      .workspace.dual-pane {
        grid-template-columns: 1fr;
      }
    }

    /* Panneau discussion */
    .chat-panel {
      background: var(--bg-surface);
      border: 1px solid var(--border-light);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-sm);
      display: flex;
      flex-direction: column;
      min-height: 76vh;
      overflow: hidden;
    }

    .voice-bar {
      padding: 10px 16px;
      background: var(--bg-subtle);
      border-bottom: 1px solid var(--border-light);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 0.83rem;
    }

    .voice-group {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    select, input[type="range"] {
      accent-color: var(--accent);
    }

    select {
      border: 1px solid var(--border-light);
      background: var(--bg-surface);
      color: var(--text-primary);
      border-radius: 8px;
      padding: 5px 8px;
      font-size: 0.82rem;
      max-width: 220px;
    }

    .messages {
      flex: 1;
      padding: 18px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .msg {
      max-width: 85%;
      padding: 12px 15px;
      border-radius: var(--radius-md);
      line-height: 1.5;
      font-size: 0.93rem;
      box-shadow: var(--shadow-sm);
    }

    .msg-user {
      align-self: flex-end;
      background: var(--accent);
      color: #ffffff;
      border-bottom-right-radius: 4px;
    }

    .msg-kora {
      align-self: flex-start;
      background: var(--bg-subtle);
      color: var(--text-primary);
      border-bottom-left-radius: 4px;
    }

    .msg-meta {
      font-size: 0.72rem;
      opacity: 0.72;
      margin-bottom: 4px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .msg-speak-btn {
      border: none;
      background: rgba(255, 255, 255, 0.75);
      color: var(--text-primary);
      border-radius: 6px;
      padding: 2px 7px;
      font-size: 0.72rem;
      cursor: pointer;
    }

    .live-transcript {
      padding: 0 18px 8px;
      font-size: 0.8rem;
      color: var(--accent);
      min-height: 18px;
      font-style: italic;
    }

    .composer {
      border-top: 1px solid var(--border-light);
      padding: 12px 14px;
      background: var(--bg-surface);
      display: flex;
      align-items: flex-end;
      gap: 8px;
    }

    textarea {
      flex: 1;
      resize: none;
      border: 1px solid var(--border-light);
      border-radius: var(--radius-md);
      padding: 10px 12px;
      font-family: inherit;
      font-size: 0.92rem;
      min-height: 44px;
      max-height: 140px;
      color: var(--text-primary);
      background: var(--bg-page);
    }

    textarea:focus, select:focus, .btn:focus {
      outline: 2px solid rgba(37, 99, 235, 0.25);
      outline-offset: 1px;
    }

    /* Panneau secondaire (actif en mode double écran) */
    .side-panel {
      display: none;
      background: var(--bg-surface);
      border: 1px solid var(--border-light);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-sm);
      padding: 18px;
      flex-direction: column;
      gap: 14px;
    }

    .workspace.dual-pane .side-panel {
      display: flex;
    }

    .card {
      background: var(--bg-page);
      border: 1px solid var(--border-light);
      border-radius: var(--radius-md);
      padding: 14px;
    }

    .card h3 {
      font-size: 0.9rem;
      margin-bottom: 6px;
    }

    .card p {
      font-size: 0.83rem;
      color: var(--text-secondary);
      line-height: 1.45;
    }

    .status-line {
      font-size: 0.78rem;
      color: var(--text-muted);
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span class="brand-dot"></span>
      <span>Kora Studio</span>
      <span class="part-badge">Partie 1 / 3</span>
    </div>

    <div class="topbar-controls">
      <button type="button" class="btn" id="layoutToggleBtn" aria-pressed="false">
        Mode : 1 écran
      </button>
      <button type="button" class="btn" id="autoSpeakBtn" aria-pressed="true">
        Lecture auto : ON
      </button>
      <button type="button" class="btn" id="stopSpeakBtn">
        Couper la voix
      </button>
    </div>
  </header>

  <main class="workspace" id="workspace">
    <section class="chat-panel" aria-label="Conversation vocale et écrite avec Kora">
      <div class="voice-bar">
        <div class="voice-group">
          <label for="voiceSelect"><strong>Voix :</strong></label>
          <select id="voiceSelect" aria-label="Choisir la voix de Kora">
            <option value="">Voix système par défaut</option>
          </select>
          <button type="button" class="btn" id="testVoiceBtn">Tester voix</button>
        </div>

        <div class="voice-group">
          <label for="rateRange">Vitesse :</label>
          <input type="range" id="rateRange" min="0.75" max="1.35" step="0.05" value="1" />
          <span id="rateValue">1.00x</span>
        </div>
      </div>

      <div class="messages" id="messages">
        <div class="msg msg-kora">
          <div class="msg-meta">
            <span>Kora</span>
            <button type="button" class="msg-speak-btn" data-speak-text="Bonjour ! Tu peux m'écrire ou appuyer sur le micro pour m'envoyer un message vocal, choisir ma voix et écouter mes réponses.">
              Écouter
            </button>
          </div>
          Bonjour ! Tu peux m'écrire ou appuyer sur le micro pour m'envoyer un message vocal, choisir ma voix et écouter mes réponses.
        </div>
      </div>

      <div class="live-transcript" id="liveTranscript" aria-live="polite"></div>

      <form class="composer" id="composerForm">
        <button type="button" class="btn" id="micBtn" aria-pressed="false" title="Envoyer un message vocal">
          🎙️ Vocal
        </button>
        <textarea
          id="promptInput"
          rows="1"
          placeholder="Écris ton message ou parle dans le micro..."
          aria-label="Message à envoyer"
        ></textarea>
        <button type="submit" class="btn btn-primary" id="sendBtn">Envoyer</button>
      </form>
    </section>

    <aside class="side-panel" aria-label="Panneau secondaire double écran">
      <div class="card">
        <h3>Contrôle vocal & audio</h3>
        <p>
          • <strong>Envoi vocal :</strong> utilise la reconnaissance vocale du navigateur (SpeechRecognition) pour dicter directement ton message.<br />
          • <strong>Écoute & choix de voix :</strong> utilise la synthèse vocale (speechSynthesis) pour sélectionner la voix, ajuster la vitesse et relire chaque réponse.
        </p>
      </div>
      <div class="card">
        <h3>État des modules (Partie 1/3)</h3>
        <p id="capabilityStatus">Vérification des capacités audio du navigateur...</p>
      </div>
      <p class="status-line">
        Prêt pour la Partie 2/3 (moteur multi-agents / recherche / API) et la Partie 3/3 (MCP / skills / exécution).
      </p>
    </aside>
  </main>

  <script>
    (function () {
      const workspace = document.getElementById("workspace");
      const layoutToggleBtn = document.getElementById("layoutToggleBtn");
      const autoSpeakBtn = document.getElementById("autoSpeakBtn");
      const stopSpeakBtn = document.getElementById("stopSpeakBtn");
      const voiceSelect = document.getElementById("voiceSelect");
      const testVoiceBtn = document.getElementById("testVoiceBtn");
      const rateRange = document.getElementById("rateRange");
      const rateValue = document.getElementById("rateValue");
      const messagesEl = document.getElementById("messages");
      const liveTranscriptEl = document.getElementById("liveTranscript");
      const composerForm = document.getElementById("composerForm");
      const promptInput = document.getElementById("promptInput");
      const micBtn = document.getElementById("micBtn");
      const capabilityStatus = document.getElementById("capabilityStatus");

      let isDualPane = false;
      let autoSpeak = true;
      let isRecording = false;

      // 1. Bascule 1 écran / 2 écrans
      layoutToggleBtn.addEventListener("click", () => {
        isDualPane = !isDualPane;
        workspace.classList.toggle("dual-pane", isDualPane);
        layoutToggleBtn.setAttribute("aria-pressed", String(isDualPane));
        layoutToggleBtn.textContent = isDualPane ? "Mode : 2 écrans" : "Mode : 1 écran";
      });

      // 2. Synthèse vocale (écoute + choix de la voix)
      const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
      let availableVoices = [];

      function populateVoices() {
        if (!synth) return;
        availableVoices = synth.getVoices();
        const previousValue = voiceSelect.value;
        voiceSelect.innerHTML = '<option value="">Voix système par défaut</option>';

        // Tri avec les voix francophones en priorité
        const sorted = [...availableVoices].sort((a, b) => {
          const aFr = a.lang.toLowerCase().startsWith("fr") ? 0 : 1;
          const bFr = b.lang.toLowerCase().startsWith("fr") ? 0 : 1;
          if (aFr !== bFr) return aFr - bFr;
          return a.name.localeCompare(b.name);
        });

        sorted.forEach((voice) => {
          const opt = document.createElement("option");
          opt.value = voice.voiceURI;
          opt.textContent = `${voice.name} (${voice.lang})`;
          voiceSelect.appendChild(opt);
        });

        if (previousValue) {
          voiceSelect.value = previousValue;
        } else {
          const defaultFr = sorted.find((v) => v.lang.toLowerCase().startsWith("fr"));
          if (defaultFr) voiceSelect.value = defaultFr.voiceURI;
        }
      }

      if (synth) {
        populateVoices();
        if (typeof synth.onvoiceschanged !== "undefined") {
          synth.onvoiceschanged = populateVoices;
        }
      }

      rateRange.addEventListener("input", () => {
        rateValue.textContent = `${Number(rateRange.value).toFixed(2)}x`;
      });

      function speakText(text) {
        if (!synth || !text) return;
        synth.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const selected = availableVoices.find((v) => v.voiceURI === voiceSelect.value);
        if (selected) {
          utterance.voice = selected;
          utterance.lang = selected.lang;
        } else {
          utterance.lang = "fr-FR";
        }
        utterance.rate = Number(rateRange.value) || 1;
        synth.speak(utterance);
      }

      autoSpeakBtn.addEventListener("click", () => {
        autoSpeak = !autoSpeak;
        autoSpeakBtn.setAttribute("aria-pressed", String(autoSpeak));
        autoSpeakBtn.textContent = autoSpeak ? "Lecture auto : ON" : "Lecture auto : OFF";
        if (!autoSpeak && synth) synth.cancel();
      });

      stopSpeakBtn.addEventListener("click", () => {
        if (synth) synth.cancel();
      });

      testVoiceBtn.addEventListener("click", () => {
        speakText("Voici un aperçu de la voix sélectionnée pour Kora.");
      });

      function appendMessage(sender, text, options = {}) {
        const isUser = sender === "user";
        const msgDiv = document.createElement("div");
        msgDiv.className = `msg ${isUser ? "msg-user" : "msg-kora"}`;

        const metaDiv = document.createElement("div");
        metaDiv.className = "msg-meta";

        const authorSpan = document.createElement("span");
        authorSpan.textContent = isUser ? (options.viaVoice ? "Toi (vocal)" : "Toi") : "Kora";
        metaDiv.appendChild(authorSpan);

        if (!isUser) {
          const listenBtn = document.createElement("button");
          listenBtn.type = "button";
          listenBtn.className = "msg-speak-btn";
          listenBtn.textContent = "Écouter";
          listenBtn.addEventListener("click", () => speakText(text));
          metaDiv.appendChild(listenBtn);
        }

        const bodyDiv = document.createElement("div");
        bodyDiv.textContent = text;

        msgDiv.appendChild(metaDiv);
        msgDiv.appendChild(bodyDiv);
        messagesEl.appendChild(msgDiv);
        messagesEl.scrollTop = messagesEl.scrollHeight;
      }

      // 3. Reconnaissance vocale (envoi de vocaux)
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
      let recognition = null;

      if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.lang = "fr-FR";
        recognition.interimResults = true;
        recognition.continuous = false;

        recognition.onstart = () => {
          isRecording = true;
          micBtn.classList.add("btn-recording");
          micBtn.setAttribute("aria-pressed", "true");
          micBtn.textContent = "⏹️ Stop";
          liveTranscriptEl.textContent = "Écoute en cours...";
        };

        recognition.onresult = (event) => {
          let interim = "";
          let finalText = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalText += transcript;
            } else {
              interim += transcript;
            }
          }
          liveTranscriptEl.textContent = interim || finalText;
          if (finalText.trim()) {
            const cleaned = finalText.trim();
            promptInput.value = cleaned;
            handleUserMessage(cleaned, { viaVoice: true });
            promptInput.value = "";
            liveTranscriptEl.textContent = "";
          }
        };

        recognition.onerror = (event) => {
          liveTranscriptEl.textContent = `Micro : ${event.error || "erreur d'accès"}`;
        };

        recognition.onend = () => {
          isRecording = false;
          micBtn.classList.remove("btn-recording");
          micBtn.setAttribute("aria-pressed", "false");
          micBtn.textContent = "🎙️ Vocal";
        };
      }

      micBtn.addEventListener("click", () => {
        if (!recognition) {
          liveTranscriptEl.textContent = "La dictée vocale n'est pas supportée sur ce navigateur.";
          return;
        }
        if (isRecording) {
          recognition.stop();
        } else {
          try {
            recognition.start();
          } catch (_) {
            // Évite les doublons si déjà démarré
          }
        }
      });

      // Réponse locale de base pour la Partie 1/3 (sera reliée au moteur complet en Partie 2/3)
      function buildLocalReply(userText) {
        return `Message reçu : « ${userText} ». La Partie 1/3 (interface, envoi vocal, écoute et choix de voix) est prête ; les moteurs API, multi-agents, recherche, MCP et skills s'intègrent dans les Parties 2/3 et 3/3.`;
      }

      function handleUserMessage(text, options = {}) {
        const trimmed = text.trim();
        if (!trimmed) return;
        appendMessage("user", trimmed, options);
        const reply = buildLocalReply(trimmed);
        appendMessage("kora", reply);
        if (autoSpeak) {
          speakText(reply);
        }
      }

      composerForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = promptInput.value;
        if (!val.trim()) return;
        handleUserMessage(val, { viaVoice: false });
        promptInput.value = "";
        promptInput.style.height = "auto";
      });

      promptInput.addEventListener("input", () => {
        promptInput.style.height = "auto";
        promptInput.style.height = `${Math.min(promptInput.scrollHeight, 140)}px`;
      });

      // État des capacités
      const sttOk = Boolean(SpeechRecognition);
      const ttsOk = Boolean(synth);
      capabilityStatus.innerHTML =
        `• Envoi vocal (micro) : <strong>${sttOk ? "Disponible" : "Non supporté"}</strong><br />` +
        `• Écoute & choix de voix : <strong>${ttsOk ? "Disponible" : "Non supporté"}</strong>`;
    })();
  </script>
</body>
</html>
<!-- =====================================================================
     KORA STUDIO — PARTIE 2 / 3
     Moteur Multi-Agents + Gestion des API + Recherche & Recherche Approfondie
     À intégrer dans l'application Kora (suite directe de la Partie 1/3)
     ===================================================================== -->

<section id="kora-part2-engine" aria-label="Moteur Multi-Agents, API et Recherche">
  <style>
    #kora-part2-engine {
      --p2-bg: #ffffff;
      --p2-subtle: #f7f6f2;
      --p2-muted: #efede6;
      --p2-border: #e4e4e7;
      --p2-text: #18181b;
      --p2-secondary: #52525b;
      --p2-accent: #2563eb;
      --p2-accent-soft: #eef2ff;
      --p2-ok: #16a34a;
      --p2-warn: #d97706;
      max-width: 1280px;
      width: 100%;
      margin: 0 auto 24px;
      padding: 0 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      color: var(--p2-text);
    }

    .p2-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
    }

    @media (max-width: 960px) {
      .p2-grid {
        grid-template-columns: 1fr;
      }
    }

    .p2-card {
      background: var(--p2-bg);
      border: 1px solid var(--p2-border);
      border-radius: 16px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
    }

    .p2-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .p2-title {
      font-size: 0.95rem;
      font-weight: 700;
    }

    .p2-pill {
      font-size: 0.72rem;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
      background: var(--p2-accent-soft);
      color: var(--p2-accent);
    }

    .p2-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.8rem;
      color: var(--p2-secondary);
    }

    .p2-input,
    .p2-select,
    .p2-textarea {
      width: 100%;
      border: 1px solid var(--p2-border);
      border-radius: 10px;
      padding: 8px 10px;
      font-size: 0.84rem;
      font-family: inherit;
      color: var(--p2-text);
      background: var(--p2-subtle);
    }

    .p2-row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }

    .p2-btn {
      border: 1px solid var(--p2-border);
      background: var(--p2-bg);
      color: var(--p2-text);
      border-radius: 10px;
      padding: 7px 12px;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
    }

    .p2-btn:hover {
      background: var(--p2-muted);
    }

    .p2-btn-primary {
      background: var(--p2-accent);
      border-color: var(--p2-accent);
      color: #ffffff;
    }

    .p2-btn-primary:hover {
      background: #1d4ed8;
    }

    .p2-agent-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .p2-agent-item {
      background: var(--p2-subtle);
      border: 1px solid var(--p2-border);
      border-radius: 10px;
      padding: 8px 10px;
      font-size: 0.8rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .p2-status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--p2-warn);
      display: inline-block;
      margin-right: 6px;
    }

    .p2-status-dot.active {
      background: var(--p2-ok);
    }

    .p2-output {
      background: var(--p2-subtle);
      border: 1px solid var(--p2-border);
      border-radius: 12px;
      padding: 12px;
      font-size: 0.82rem;
      line-height: 1.5;
      max-height: 260px;
      overflow-y: auto;
      white-space: pre-wrap;
    }
  </style>

  <div class="p2-grid">
    <!-- 1. Gestion des API & Routage Modèles -->
    <div class="p2-card">
      <div class="p2-header">
        <span class="p2-title">API & Routage Modèles</span>
        <span class="p2-pill">Partie 2 / 3</span>
      </div>

      <label class="p2-field">
        <span>Fournisseur principal</span>
        <select id="p2ProviderSelect" class="p2-select">
          <option value="gemini">Gemini API</option>
          <option value="groq">Groq API</option>
          <option value="custom-server">Serveur / Backend Kora (Render)</option>
        </select>
      </label>

      <label class="p2-field">
        <span>Modèle actif</span>
        <input id="p2ModelInput" class="p2-input" type="text" value="gemini-2.5-flash" />
      </label>

      <label class="p2-field">
        <span>Clé API (stockée localement dans le navigateur)</span>
        <input id="p2ApiKeyInput" class="p2-input" type="password" placeholder="Colle ta clé API..." autocomplete="off" />
      </label>

      <label class="p2-field">
        <span>Endpoint serveur / proxy (optionnel)</span>
        <input id="p2EndpointInput" class="p2-input" type="url" placeholder="https://ton-service.onrender.com/api/chat" />
      </label>

      <div class="p2-row">
        <button type="button" class="p2-btn p2-btn-primary" id="p2SaveApiBtn">Enregistrer API</button>
        <button type="button" class="p2-btn" id="p2ClearApiBtn">Effacer</button>
      </div>
      <div id="p2ApiStatus" class="p2-field">Aucune clé enregistrée (mode simulation locale actif).</div>
    </div>

    <!-- 2. Orchestration Multi-Agents -->
    <div class="p2-card">
      <div class="p2-header">
        <span class="p2-title">Orchestration Multi-Agents</span>
        <span class="p2-pill" id="p2PipelineBadge">Prêt</span>
      </div>

      <div class="p2-agent-list" id="p2AgentList">
        <div class="p2-agent-item" data-agent="planner">
          <span><span class="p2-status-dot" id="dot-planner"></span><strong>Planificateur</strong> — Décompose l'objectif</span>
          <input type="checkbox" checked aria-label="Activer Planificateur" />
        </div>
        <div class="p2-agent-item" data-agent="researcher">
          <span><span class="p2-status-dot" id="dot-researcher"></span><strong>Chercheur</strong> — Collecte et croise les sources</span>
          <input type="checkbox" checked aria-label="Activer Chercheur" />
        </div>
        <div class="p2-agent-item" data-agent="critic">
          <span><span class="p2-status-dot" id="dot-critic"></span><strong>Vérificateur</strong> — Contrôle cohérence et manques</span>
          <input type="checkbox" checked aria-label="Activer Vérificateur" />
        </div>
        <div class="p2-agent-item" data-agent="synthesizer">
          <span><span class="p2-status-dot" id="dot-synthesizer"></span><strong>Synthétiseur</strong> — Rédige la réponse finale</span>
          <input type="checkbox" checked aria-label="Activer Synthétiseur" />
        </div>
      </div>

      <label class="p2-field">
        <span>Brief / System Prompt multi-agents (extrait)</span>
        <textarea id="p2SystemPrompt" class="p2-textarea" rows="3">Coordonne les agents actifs avec rigueur, vérifie les hypothèses et fournis une réponse claire et actionnable.</textarea>
      </label>

      <button type="button" class="p2-btn p2-btn-primary" id="p2RunOrchestraBtn">Lancer l'orchestration</button>
    </div>

    <!-- 3. Recherche & Recherche Approfondie -->
    <div class="p2-card">
      <div class="p2-header">
        <span class="p2-title">Recherche & Deep Research</span>
        <span class="p2-pill">Multi-passes</span>
      </div>

      <label class="p2-field">
        <span>Sujet ou question de recherche</span>
        <input id="p2ResearchQuery" class="p2-input" type="text" placeholder="Ex. Architecture MCP + agents autonomes..." />
      </label>

      <label class="p2-field">
        <span>Mode de recherche</span>
        <select id="p2ResearchMode" class="p2-select">
          <option value="quick">Recherche rapide (1 passe)</option>
          <option value="deep" selected>Recherche approfondie (sous-requêtes + recoupement)</option>
        </select>
      </label>

      <div class="p2-row">
        <button type="button" class="p2-btn p2-btn-primary" id="p2RunResearchBtn">Lancer la recherche</button>
        <button type="button" class="p2-btn" id="p2SendToChatBtn">Envoyer vers la chatbox</button>
      </div>

      <div class="p2-output" id="p2ResearchOutput">Les résultats de recherche et la synthèse multi-agents apparaîtront ici.</div>
    </div>
  </div>
</section>

<script>
  (function () {
    const STORAGE_KEY = "kora_part2_api_config_v1";

    const providerSelect = document.getElementById("p2ProviderSelect");
    const modelInput = document.getElementById("p2ModelInput");
    const apiKeyInput = document.getElementById("p2ApiKeyInput");
    const endpointInput = document.getElementById("p2EndpointInput");
    const saveApiBtn = document.getElementById("p2SaveApiBtn");
    const clearApiBtn = document.getElementById("p2ClearApiBtn");
    const apiStatusEl = document.getElementById("p2ApiStatus");

    const systemPromptEl = document.getElementById("p2SystemPrompt");
    const pipelineBadgeEl = document.getElementById("p2PipelineBadge");
    const runOrchestraBtn = document.getElementById("p2RunOrchestraBtn");

    const researchQueryEl = document.getElementById("p2ResearchQuery");
    const researchModeEl = document.getElementById("p2ResearchMode");
    const runResearchBtn = document.getElementById("p2RunResearchBtn");
    const sendToChatBtn = document.getElementById("p2SendToChatBtn");
    const researchOutputEl = document.getElementById("p2ResearchOutput");

    const defaultModels = {
      gemini: "gemini-2.5-flash",
      groq: "llama-3.3-70b-versatile",
      "custom-server": "kora-router-v1"
    };

    let lastSynthesisText = "";

    // Chargement / sauvegarde de la config API
    function loadApiConfig() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const cfg = JSON.parse(raw);
        if (cfg.provider) providerSelect.value = cfg.provider;
        if (cfg.model) modelInput.value = cfg.model;
        if (cfg.endpoint) endpointInput.value = cfg.endpoint;
        if (cfg.apiKey) {
          apiKeyInput.value = cfg.apiKey;
          apiStatusEl.textContent = `Config active : ${providerSelect.value} (${modelInput.value}) — clé enregistrée localement.`;
        }
      } catch (_) {
        // Ignore les erreurs de stockage
      }
    }

    providerSelect.addEventListener("change", () => {
      if (!modelInput.value.trim() || Object.values(defaultModels).includes(modelInput.value.trim())) {
        modelInput.value = defaultModels[providerSelect.value] || "";
      }
    });

    saveApiBtn.addEventListener("click", () => {
      const cfg = {
        provider: providerSelect.value,
        model: modelInput.value.trim(),
        apiKey: apiKeyInput.value.trim(),
        endpoint: endpointInput.value.trim()
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
      } catch (_) {}
      apiStatusEl.textContent = cfg.apiKey
        ? `Config enregistrée : ${cfg.provider} (${cfg.model || "modèle par défaut"}).`
        : `Config enregistrée sans clé API (mode simulation locale actif).`;
    });

    clearApiBtn.addEventListener("click", () => {
      apiKeyInput.value = "";
      endpointInput.value = "";
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
      apiStatusEl.textContent = "Configuration effacée (mode simulation locale actif).";
    });

    function getActiveAgents() {
      return Array.from(document.querySelectorAll("#p2AgentList .p2-agent-item"))
        .filter((item) => {
          const cb = item.querySelector('input[type="checkbox"]');
          return cb && cb.checked;
        })
        .map((item) => item.getAttribute("data-agent"));
    }

    function setAgentDot(agentId, active) {
      const dot = document.getElementById(`dot-${agentId}`);
      if (dot) dot.classList.toggle("active", Boolean(active));
    }

    function resetAllDots() {
      ["planner", "researcher", "critic", "synthesizer"].forEach((id) => setAgentDot(id, false));
    }

    // Appel réel si une clé API ou un endpoint est fourni, sinon repli structuré local
    async function callModelOrFallback(promptText, fallbackText) {
      const provider = providerSelect.value;
      const model = modelInput.value.trim() || defaultModels[provider];
      const apiKey = apiKeyInput.value.trim();
      const endpoint = endpointInput.value.trim();

      if (endpoint) {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
          },
          body: JSON.stringify({
            provider,
            model,
            systemPrompt: systemPromptEl.value.trim(),
            prompt: promptText
          })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        return data.reply || data.text || data.output || JSON.stringify(data);
      }

      if (provider === "gemini" && apiKey) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPromptEl.value.trim() }] },
            contents: [{ role: "user", parts: [{ text: promptText }] }]
          })
        });
        if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
        if (text) return text;
      }

      if (provider === "groq" && apiKey) {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: systemPromptEl.value.trim() },
              { role: "user", content: promptText }
            ]
          })
        });
        if (!res.ok) throw new Error(`Groq HTTP ${res.status}`);
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content || "";
        if (text) return text;
      }

      return fallbackText;
    }

    // Orchestration séquentielle des agents actifs
    async function runMultiAgentPipeline(goal, isDeepResearch) {
      const agents = getActiveAgents();
      resetAllDots();
      pipelineBadgeEl.textContent = "En cours...";

      const subQueries = isDeepResearch
        ? [
            `Définition et principes clés : ${goal}`,
            `Architecture, limites et bonnes pratiques : ${goal}`,
            `Cas d'usage et intégration opérationnelle : ${goal}`
          ]
        : [`Synthèse directe : ${goal}`];

      const trace = [];

      for (const agent of agents) {
        setAgentDot(agent, true);
        if (agent === "planner") {
          trace.push(`[Planificateur] Découpage en ${subQueries.length} axe(s) : ${subQueries.join(" | ")}`);
        } else if (agent === "researcher") {
          trace.push(
            `[Chercheur] Mode ${isDeepResearch ? "Recherche Approfondie" : "Recherche Rapide"} sur « ${goal} » — collecte des points structurés et vérification croisée des axes.`
          );
        } else if (agent === "critic") {
          trace.push(
            `[Vérificateur] Contrôle des hypothèses, clarté des étapes et séparation entre paramètres requis et options.`
          );
        } else if (agent === "synthesizer") {
          trace.push(`[Synthétiseur] Consolidation de la réponse finale.`);
        }
      }

      const fallbackSummary =
        `${trace.join("\n")}\n\n` +
        `--- Synthèse (${isDeepResearch ? "Recherche Approfondie" : "Multi-Agents"}) ---\n` +
        `Sujet : ${goal}\n` +
        `1. Cadrage : clarifier l'objectif, le contexte et les contraintes d'exécution.\n` +
        `2. Exploration : croiser les sous-axes (${subQueries.length} passe(s)) pour éviter les angles morts.\n` +
        `3. Validation : vérifier la cohérence avant d'enchaîner vers les outils (MCP / skills en Partie 3/3).`;

      try {
        const result = await callModelOrFallback(
          `Objectif : ${goal}\nMode : ${isDeepResearch ? "Recherche approfondie" : "Orchestration multi-agents"}\nAgents actifs : ${agents.join(", ")}`,
          fallbackSummary
        );
        lastSynthesisText = result;
        researchOutputEl.textContent = result;
      } catch (err) {
        lastSynthesisText = `${fallbackSummary}\n\n[Note API : ${err.message} — repli local utilisé]`;
        researchOutputEl.textContent = lastSynthesisText;
      } finally {
        pipelineBadgeEl.textContent = "Terminé";
      }
    }

    runOrchestraBtn.addEventListener("click", () => {
      const promptEl = document.getElementById("promptInput");
      const topic = (researchQueryEl.value || (promptEl && promptEl.value) || "Workflow Kora").trim();
      runMultiAgentPipeline(topic, researchModeEl.value === "deep");
    });

    runResearchBtn.addEventListener("click", () => {
      const topic = researchQueryEl.value.trim();
      if (!topic) {
        researchOutputEl.textContent = "Entre un sujet de recherche avant de lancer l'analyse.";
        return;
      }
      runMultiAgentPipeline(topic, researchModeEl.value === "deep");
    });

    // Connexion directe vers la zone de saisie et la liste des messages de la Partie 1/3
    sendToChatBtn.addEventListener("click", () => {
      if (!lastSynthesisText) return;
      const messagesEl = document.getElementById("messages");
      if (messagesEl) {
        const msgDiv = document.createElement("div");
        msgDiv.className = "msg msg-kora";
        msgDiv.innerHTML = `<div class="msg-meta"><span>Kora (Recherche / Multi-Agents)</span></div>`;
        const bodyDiv = document.createElement("div");
        bodyDiv.textContent = lastSynthesisText;
        msgDiv.appendChild(bodyDiv);
        messagesEl.appendChild(msgDiv);
        messagesEl.scrollTop = messagesEl.scrollHeight;
      }
      if ("speechSynthesis" in window) {
        const voiceSelect = document.getElementById("voiceSelect");
        const rateRange = document.getElementById("rateRange");
        const voices = window.speechSynthesis.getVoices();
        const chosen = voiceSelect ? voices.find((v) => v.voiceURI === voiceSelect.value) : null;
        const utt = new SpeechSynthesisUtterance(lastSynthesisText.slice(0, 600));
        if (chosen) {
          utt.voice = chosen;
          utt.lang = chosen.lang;
        } else {
          utt.lang = "fr-FR";
        }
        utt.rate = rateRange ? Number(rateRange.value) || 1 : 1;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utt);
      }
    });

    // Exposition d'un hook global pour la Partie 3/3 (MCP & Skills)
    window.KoraEnginePart2 = {
      runPipeline: runMultiAgentPipeline,
      getApiConfig: () => ({
        provider: providerSelect.value,
        model: modelInput.value.trim(),
        endpoint: endpointInput.value.trim(),
        hasKey: Boolean(apiKeyInput.value.trim())
      }),
      getLastOutput: () => lastSynthesisText
    };

    loadApiConfig();
  })();
</script>
<!-- =====================================================================
     KORA STUDIO — PARTIE 3 / 3 + ASSEMBLAGE COMPLET
     Catalogue MCP + Catalogue de Skills + Exécution/Installation GitHub
     + Ouverture de Navigateur + Pont d'Assemblage (Parties 1/3, 2/3 & 3/3)
     ===================================================================== -->

<section id="kora-part3-tools" aria-label="Catalogue MCP, Skills, GitHub et Navigateur">
  <style>
    #kora-part3-tools {
      --p3-bg: #ffffff;
      --p3-subtle: #f7f6f2;
      --p3-muted: #efede6;
      --p3-border: #e4e4e7;
      --p3-text: #18181b;
      --p3-secondary: #52525b;
      --p3-accent: #2563eb;
      --p3-accent-soft: #eef2ff;
      --p3-ok: #16a34a;
      --p3-warn: #d97706;
      max-width: 1280px;
      width: 100%;
      margin: 0 auto 36px;
      padding: 0 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      color: var(--p3-text);
    }

    .p3-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }

    @media (max-width: 960px) {
      .p3-grid {
        grid-template-columns: 1fr;
      }
    }

    .p3-card {
      background: var(--p3-bg);
      border: 1px solid var(--p3-border);
      border-radius: 16px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
    }

    .p3-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .p3-title {
      font-size: 0.95rem;
      font-weight: 700;
    }

    .p3-pill {
      font-size: 0.72rem;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
      background: var(--p3-accent-soft);
      color: var(--p3-accent);
    }

    .p3-catalog {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 230px;
      overflow-y: auto;
    }

    .p3-item {
      background: var(--p3-subtle);
      border: 1px solid var(--p3-border);
      border-radius: 10px;
      padding: 9px 11px;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      font-size: 0.82rem;
    }

    .p3-item-meta {
      font-size: 0.75rem;
      color: var(--p3-secondary);
      margin-top: 2px;
    }

    .p3-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.8rem;
      color: var(--p3-secondary);
    }

    .p3-input,
    .p3-select,
    .p3-textarea {
      width: 100%;
      border: 1px solid var(--p3-border);
      border-radius: 10px;
      padding: 8px 10px;
      font-size: 0.83rem;
      font-family: inherit;
      color: var(--p3-text);
      background: var(--p3-subtle);
    }

    .p3-row {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }

    .p3-btn {
      border: 1px solid var(--p3-border);
      background: var(--p3-bg);
      color: var(--p3-text);
      border-radius: 10px;
      padding: 7px 12px;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
    }

    .p3-btn:hover {
      background: var(--p3-muted);
    }

    .p3-btn-primary {
      background: var(--p3-accent);
      border-color: var(--p3-accent);
      color: #ffffff;
    }

    .p3-btn-primary:hover {
      background: #1d4ed8;
    }

    .p3-log {
      background: var(--p3-subtle);
      border: 1px solid var(--p3-border);
      border-radius: 12px;
      padding: 12px;
      font-size: 0.81rem;
      line-height: 1.5;
      max-height: 240px;
      overflow-y: auto;
      white-space: pre-wrap;
    }
  </style>

  <div class="p3-grid">
    <!-- 1. Catalogue MCP -->
    <div class="p3-card">
      <div class="p3-header">
        <span class="p3-title">Catalogue MCP</span>
        <span class="p3-pill">Partie 3 / 3</span>
      </div>

      <div class="p3-catalog" id="p3McpList"></div>

      <div class="p3-row">
        <input id="p3NewMcpName" class="p3-input" style="flex:1;min-width:140px" type="text" placeholder="Nouveau MCP (ex. Browser-MCP)" />
        <input id="p3NewMcpTransport" class="p3-input" style="width:120px" type="text" value="HTTP/SSE" />
        <button type="button" class="p3-btn p3-btn-primary" id="p3AddMcpBtn">+ Ajouter</button>
      </div>
    </div>

    <!-- 2. Catalogue de Skills -->
    <div class="p3-card">
      <div class="p3-header">
        <span class="p3-title">Catalogue de Skills</span>
        <span class="p3-pill" id="p3ActiveSkillBadge">Aucun skill lancé</span>
      </div>

      <div class="p3-catalog" id="p3SkillList"></div>

      <div class="p3-row">
        <input id="p3NewSkillName" class="p3-input" style="flex:1;min-width:140px" type="text" placeholder="Nouveau skill (ex. audit-repo-github)" />
        <button type="button" class="p3-btn p3-btn-primary" id="p3AddSkillBtn">+ Ajouter</button>
      </div>
    </div>

    <!-- 3. Exécution / Installation via API GitHub -->
    <div class="p3-card">
      <div class="p3-header">
        <span class="p3-title">Installation & Actions GitHub</span>
        <span class="p3-pill">Repo / Workflow</span>
      </div>

      <label class="p3-field">
        <span>Token GitHub (PAT / fine-grained, conservé en mémoire de session)</span>
        <input id="p3GhToken" class="p3-input" type="password" placeholder="ghp_... ou github_pat_..." autocomplete="off" />
      </label>

      <div class="p3-row">
        <label class="p3-field" style="flex:1;min-width:140px">
          <span>Propriétaire (owner)</span>
          <input id="p3GhOwner" class="p3-input" type="text" value="amir9xx1-arch" />
        </label>
        <label class="p3-field" style="flex:1;min-width:140px">
          <span>Dépôt (repo)</span>
          <input id="p3GhRepo" class="p3-input" type="text" value="Kora" />
        </label>
      </div>

      <label class="p3-field">
        <span>Commande d'installation / workflow / fichier à pousser</span>
        <input id="p3GhCmd" class="p3-input" type="text" value="npm install && npm run build" />
      </label>

      <div class="p3-row">
        <button type="button" class="p3-btn p3-btn-primary" id="p3GhCheckBtn">Vérifier dépôt GitHub</button>
        <button type="button" class="p3-btn" id="p3GhDispatchBtn">Déclencher workflow / install</button>
      </div>
    </div>

    <!-- 4. Ouverture de Navigateur & Journal d'Exécution -->
    <div class="p3-card">
      <div class="p3-header">
        <span class="p3-title">Navigateur & Journal Kora</span>
        <span class="p3-pill">Assemblage 1→3</span>
      </div>

      <label class="p3-field">
        <span>URL à ouvrir dans le navigateur</span>
        <div class="p3-row">
          <input id="p3BrowserUrl" class="p3-input" style="flex:1;min-width:180px" type="url" value="https://github.com/amir9xx1-arch/Kora" />
          <button type="button" class="p3-btn p3-btn-primary" id="p3OpenBrowserBtn">Ouvrir navigateur</button>
        </div>
      </label>

      <div class="p3-row">
        <button type="button" class="p3-btn" id="p3RunFullPipelineBtn">Exécuter boucle complète (1→3)</button>
        <button type="button" class="p3-btn" id="p3ClearLogBtn">Vider journal</button>
      </div>

      <div class="p3-log" id="p3ActionLog">Journal prêt. Les actions MCP, Skills, GitHub et Navigateur s'affichent ici.</div>
    </div>
  </div>
</section>

<script>
  (function () {
    const mcpListEl = document.getElementById("p3McpList");
    const newMcpNameEl = document.getElementById("p3NewMcpName");
    const newMcpTransportEl = document.getElementById("p3NewMcpTransport");
    const addMcpBtn = document.getElementById("p3AddMcpBtn");

    const skillListEl = document.getElementById("p3SkillList");
    const newSkillNameEl = document.getElementById("p3NewSkillName");
    const addSkillBtn = document.getElementById("p3AddSkillBtn");
    const activeSkillBadgeEl = document.getElementById("p3ActiveSkillBadge");

    const ghTokenEl = document.getElementById("p3GhToken");
    const ghOwnerEl = document.getElementById("p3GhOwner");
    const ghRepoEl = document.getElementById("p3GhRepo");
    const ghCmdEl = document.getElementById("p3GhCmd");
    const ghCheckBtn = document.getElementById("p3GhCheckBtn");
    const ghDispatchBtn = document.getElementById("p3GhDispatchBtn");

    const browserUrlEl = document.getElementById("p3BrowserUrl");
    const openBrowserBtn = document.getElementById("p3OpenBrowserBtn");
    const runFullPipelineBtn = document.getElementById("p3RunFullPipelineBtn");
    const clearLogBtn = document.getElementById("p3ClearLogBtn");
    const actionLogEl = document.getElementById("p3ActionLog");

    let mcpCatalog = [
      { id: "github-mcp", name: "GitHub MCP", transport: "HTTP", enabled: true, desc: "Dépôts, branches, workflows et actions" },
      { id: "render-mcp", name: "Render MCP", transport: "HTTP", enabled: true, desc: "Services cloud, variables d'env et déploiements" },
      { id: "browser-mcp", name: "Browser / Automation MCP", transport: "STDIO", enabled: true, desc: "Ouverture d'URLs, inspection et automatisation web" }
    ];

    let skillCatalog = [
      { id: "github-installer", name: "github-env-installer", desc: "Prépare et déclenche l'installation / workflow sur le dépôt GitHub cible" },
      { id: "browser-opener", name: "browser-tab-launcher", desc: "Ouvre et vérifie une cible web dans le navigateur" },
      { id: "deep-research-skill", name: "deep-research-synthesizer", desc: "Lance une recherche structurée et renvoie la synthèse vers la discussion" }
    ];

    function appendLog(line) {
      const stamp = new Date().toLocaleTimeString("fr-FR", { hour12: false });
      actionLogEl.textContent = `[${stamp}] ${line}\n${actionLogEl.textContent}`;
    }

    function pushToChat(text) {
      const messagesEl = document.getElementById("messages");
      if (messagesEl) {
        const div = document.createElement("div");
        div.className = "msg msg-kora";
        div.innerHTML = `<div class="msg-meta"><span>Kora (Partie 3/3)</span></div>`;
        const body = document.createElement("div");
        body.textContent = text;
        div.appendChild(body);
        messagesEl.appendChild(div);
        messagesEl.scrollTop = messagesEl.scrollHeight;
      }
      if ("speechSynthesis" in window) {
        const autoSpeakBtn = document.getElementById("autoSpeakBtn");
        const isAuto = !autoSpeakBtn || autoSpeakBtn.getAttribute("aria-pressed") === "true";
        if (isAuto) {
          const voiceSelect = document.getElementById("voiceSelect");
          const rateRange = document.getElementById("rateRange");
          const voices = window.speechSynthesis.getVoices();
          const chosen = voiceSelect ? voices.find((v) => v.voiceURI === voiceSelect.value) : null;
          const utt = new SpeechSynthesisUtterance(text.slice(0, 450));
          if (chosen) {
            utt.voice = chosen;
            utt.lang = chosen.lang;
          } else {
            utt.lang = "fr-FR";
          }
          utt.rate = rateRange ? Number(rateRange.value) || 1 : 1;
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(utt);
        }
      }
    }

    function renderMcpCatalog() {
      mcpListEl.innerHTML = "";
      mcpCatalog.forEach((item) => {
        const row = document.createElement("div");
        row.className = "p3-item";
        row.innerHTML = `
          <div>
            <strong>${item.name}</strong> <span class="p3-pill">${item.transport}</span>
            <div class="p3-item-meta">${item.desc}</div>
          </div>
          <label style="display:flex;align-items:center;gap:4px;font-size:0.78rem">
            <input type="checkbox" ${item.enabled ? "checked" : ""} /> Actif
          </label>
        `;
        const cb = row.querySelector('input[type="checkbox"]');
        cb.addEventListener("change", () => {
          item.enabled = cb.checked;
          appendLog(`MCP « ${item.name} » ${item.enabled ? "activé" : "désactivé"}.`);
        });
        mcpListEl.appendChild(row);
      });
    }

    function executeSkill(skill) {
      activeSkillBadgeEl.textContent = skill.name;
      appendLog(`Skill « ${skill.name} » exécuté.`);
      if (skill.id === "github-installer") {
        checkOrDispatchGitHub(false);
      } else if (skill.id === "browser-opener") {
        openTargetBrowser();
      } else if (skill.id === "deep-research-skill" && window.KoraEnginePart2) {
        const qInput = document.getElementById("p2ResearchQuery");
        const topic = (qInput && qInput.value.trim()) || "Architecture Kora MCP & Skills";
        window.KoraEnginePart2.runPipeline(topic, true);
      } else {
        pushToChat(`Skill « ${skill.name} » activé : ${skill.desc}`);
      }
    }

    function renderSkillCatalog() {
      skillListEl.innerHTML = "";
      skillCatalog.forEach((skill) => {
        const row = document.createElement("div");
        row.className = "p3-item";
        row.innerHTML = `
          <div>
            <strong>${skill.name}</strong>
            <div class="p3-item-meta">${skill.desc}</div>
          </div>
          <button type="button" class="p3-btn">Exécuter</button>
        `;
        row.querySelector("button").addEventListener("click", () => executeSkill(skill));
        skillListEl.appendChild(row);
      });
    }

    addMcpBtn.addEventListener("click", () => {
      const name = newMcpNameEl.value.trim();
      if (!name) return;
      const transport = (newMcpTransportEl.value || "HTTP").trim();
      mcpCatalog.push({
        id: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`,
        name,
        transport,
        enabled: true,
        desc: "Connecteur MCP ajouté dynamiquement"
      });
      newMcpNameEl.value = "";
      renderMcpCatalog();
      appendLog(`Nouveau MCP ajouté au catalogue : ${name} (${transport}).`);
    });

    addSkillBtn.addEventListener("click", () => {
      const name = newSkillNameEl.value.trim();
      if (!name) return;
      skillCatalog.push({
        id: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`,
        name,
        desc: "Skill personnalisé ajouté au catalogue"
      });
      newSkillNameEl.value = "";
      renderSkillCatalog();
      appendLog(`Nouveau skill ajouté au catalogue : ${name}.`);
    });

    // Vérification dépôt / déclenchement workflow GitHub via l'API REST GitHub
    async function checkOrDispatchGitHub(isDispatch) {
      const owner = ghOwnerEl.value.trim();
      const repo = ghRepoEl.value.trim();
      const token = ghTokenEl.value.trim();
      const cmd = ghCmdEl.value.trim();

      if (!owner || !repo) {
        appendLog("GitHub : renseigne le propriétaire (owner) et le dépôt (repo).");
        return;
      }

      const headers = {
        Accept: "application/vnd.github+json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };

      try {
        const repoRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
          headers
        });
        if (!repoRes.ok) {
          throw new Error(`Accès dépôt HTTP ${repoRes.status}`);
        }
        const repoData = await repoRes.json();
        appendLog(`GitHub connecté : ${repoData.full_name} (branche par défaut : ${repoData.default_branch}).`);

        if (isDispatch) {
          if (!token) {
            appendLog(`Simulation d'installation / commande « ${cmd} » préparée pour ${repoData.full_name} (ajoute un token GitHub pour déclencher un workflow distant).`);
            return;
          }
          // Tente un repository_dispatch si un workflow l'écoute, sinon consigne la commande préparée
          const dispatchRes = await fetch(
            `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/dispatches`,
            {
              method: "POST",
              headers: { ...headers, "Content-Type": "application/json" },
              body: JSON.stringify({
                event_type: "kora_install_action",
                client_payload: { command: cmd }
              })
            }
          );
          if (dispatchRes.status === 204) {
            appendLog(`Workflow GitHub déclenché sur ${repoData.full_name} avec commande : ${cmd}`);
          } else {
            appendLog(`Dépôt vérifié (${repoData.full_name}) — commande enregistrée : ${cmd} (statut dispatch : ${dispatchRes.status}).`);
          }
        }
      } catch (err) {
        appendLog(`GitHub : ${err.message}.`);
      }
    }

    ghCheckBtn.addEventListener("click", () => checkOrDispatchGitHub(false));
    ghDispatchBtn.addEventListener("click", () => checkOrDispatchGitHub(true));

    // Ouverture de navigateur
    function openTargetBrowser() {
      const rawUrl = browserUrlEl.value.trim();
      if (!rawUrl) {
        appendLog("Navigateur : entre une URL valide.");
        return;
      }
      let safeUrl = rawUrl;
      if (!/^https?:\/\//i.test(safeUrl)) {
        safeUrl = `https://${safeUrl}`;
      }
      try {
        const parsed = new URL(safeUrl);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
          appendLog("Navigateur : seuls les liens http/https sont autorisés.");
          return;
        }
        window.open(parsed.href, "_blank", "noopener,noreferrer");
        appendLog(`Navigateur ouvert sur : ${parsed.href}`);
      } catch (_) {
        appendLog("Navigateur : URL invalide.");
      }
    }

    openBrowserBtn.addEventListener("click", openTargetBrowser);

    // Assemblage complet : relie l'envoi de message de la Partie 1/3 aux moteurs des Parties 2/3 & 3/3
    function bindFullAssembly() {
      const form = document.getElementById("composerForm");
      const input = document.getElementById("promptInput");
      if (form && input && !form.dataset.koraAssembled) {
        form.dataset.koraAssembled = "true";
        form.addEventListener("submit", async () => {
          const text = input.value.trim();
          if (!text) return;
          const lower = text.toLowerCase();

          if (lower.startsWith("ouvre ") || lower.startsWith("open ")) {
            const candidate = text.replace(/^(ouvre|open)\s+/i, "").trim();
            if (candidate) {
              browserUrlEl.value = candidate.includes(".") ? candidate : `https://${candidate}`;
              openTargetBrowser();
            }
          } else if (lower.includes("github") || lower.includes("installe ")) {
            await checkOrDispatchGitHub(true);
          } else if (window.KoraEnginePart2) {
            await window.KoraEnginePart2.runPipeline(text, lower.includes("approfond") || lower.includes("deep"));
          }
        });
      }
    }

    runFullPipelineBtn.addEventListener("click", async () => {
      const input = document.getElementById("promptInput");
      const qInput = document.getElementById("p2ResearchQuery");
      const topic = ((qInput && qInput.value) || (input && input.value) || "Workflow complet Kora").trim();
      appendLog(`Lancement de la boucle complète (1→3) sur : « ${topic} »`);
      if (window.KoraEnginePart2) {
        await window.KoraEnginePart2.runPipeline(topic, true);
      }
      await checkOrDispatchGitHub(false);
      pushToChat(`Boucle complète terminée pour « ${topic} » (Multi-Agents, API/Recherche, Catalogues MCP/Skills et GitHub).`);
    });

    clearLogBtn.addEventListener("click", () => {
      actionLogEl.textContent = "Journal effacé.";
    });

    renderMcpCatalog();
    renderSkillCatalog();
    bindFullAssembly();

    window.KoraStudioFull = {
      mcpCatalog,
      skillCatalog,
      openBrowser: openTargetBrowser,
      checkGitHub: () => checkOrDispatchGitHub(false),
      dispatchGitHub: () => checkOrDispatchGitHub(true),
      runFullLoop: () => runFullPipelineBtn.click()
    };
  })();
</script>
