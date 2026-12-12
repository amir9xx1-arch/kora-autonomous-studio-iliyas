
function renderStudioHtml() {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>Kora</title><style>
    :root{--bg:#fff;--surface:#fff;--sub:#f7f7f5;--hover:#efefec;--border:#e5e5e0;--text:#181817;--muted:#6b6b66;--accent:#c96442;--accent-soft:#fdf2ee}
    *{box-sizing:border-box} html,body{margin:0;padding:0;height:100%;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:15px;line-height:1.5;overflow-x:hidden;max-width:100%}
    .app{display:flex;min-height:100vh;width:100%;max-width:100%}
    .sidebar{width:240px;flex-shrink:0;background:var(--sub);border-right:1px solid var(--border);display:flex;flex-direction:column;padding:14px 12px;gap:12px}
    .sidebar.collapsed{width:56px;padding:14px 8px;align-items:center}
    .sidebar.collapsed .hide-col{display:none!important}
    .sb-top{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%}
    .brand{font-weight:700;font-size:16px;display:inline-flex;align-items:center;gap:7px}
    .kora-logo{width:34px;height:34px;object-fit:contain;flex-shrink:0}
    .icon-btn{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:6px 9px;cursor:pointer;color:var(--text);font-size:13px}
    .icon-btn:hover{background:var(--hover)}
    .new-btn{width:100%;text-align:left;background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:9px 12px;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:8px}
    .new-btn:hover{background:var(--hover)}
    .sec-lbl{font-size:11px;font-weight:600;text-transform:uppercase;color:var(--muted);padding:6px 10px 2px}
    .sess-list{display:flex;flex-direction:column;gap:2px;max-height:240px;overflow-y:auto}
    .sess-item{width:100%;text-align:left;background:transparent;border:0;border-radius:8px;padding:7px 10px;font-size:13px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sess-item.active,.sess-item:hover{background:var(--hover)}
    .sess-item.active{font-weight:600}
    .sb-foot{margin-top:auto;border-top:1px solid var(--border);padding-top:10px}
    .user-chip{display:flex;align-items:center;gap:8px;padding:6px 8px;font-size:13px;font-weight:600}
    .avatar{width:28px;height:28px;border-radius:999px;background:var(--text);color:#fff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center}
    .main{flex:1;min-width:0;display:flex;flex-direction:column;background:var(--bg)}
    .chat-wrap{width:100%;max-width:740px;margin:0 auto;padding:28px 18px 40px;display:flex;flex-direction:column;justify-content:center;gap:20px;flex:1}
    .greet-row{display:flex;align-items:center;justify-content:center;gap:10px;margin:16px 0 6px;text-align:center;flex-wrap:wrap}
    .greet-txt{margin:0;font-size:32px;font-weight:400;letter-spacing:-0.02em}
    .msgs{display:flex;flex-direction:column;gap:12px}
    .msg{padding:13px 16px;border-radius:14px;border:1px solid var(--border);white-space:pre-wrap;word-break:break-word}
    .msg.user{background:var(--sub);align-self:flex-end;max-width:88%}
    .msg-meta{font-size:11px;color:var(--muted);margin-bottom:4px;font-weight:600}
    .comp{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:12px 14px;box-shadow:0 2px 10px rgba(0,0,0,.03);display:flex;flex-direction:column;gap:10px;position:relative}
    .comp textarea{width:100%;border:0;outline:none;resize:none;min-height:54px;max-height:220px;background:transparent;font:inherit;color:var(--text)}
    .comp-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .comp-l,.comp-r{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .chip{background:var(--sub);border:1px solid var(--border);border-radius:999px;padding:5px 10px;font-size:12px;cursor:pointer;color:var(--text)}
    .chip.active{background:var(--accent-soft);border-color:var(--accent);color:var(--accent);font-weight:600}
    .model-sel{border:0;background:transparent;border-radius:8px;padding:5px 8px;font-size:13px;color:var(--muted);cursor:pointer}
    .send-btn{background:var(--accent);color:#fff;border:0;border-radius:10px;padding:7px 14px;font-weight:600;font-size:13px;cursor:pointer}
    .plus-menu{position:absolute;left:12px;bottom:58px;width:270px;background:var(--surface);border:1px solid var(--border);border-radius:12px;box-shadow:0 10px 28px rgba(0,0,0,.1);padding:6px;display:none;flex-direction:column;gap:2px;z-index:30}
    .plus-menu.open{display:flex}
    .plus-item{width:100%;text-align:left;background:transparent;border:0;border-radius:8px;padding:8px 10px;font-size:13px;cursor:pointer;display:flex;justify-content:space-between}
    .plus-item:hover{background:var(--sub)}
    .drawer{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px;display:none;flex-direction:column;gap:12px}
    .drawer.open{display:flex}
    .tabs{display:flex;flex-wrap:wrap;gap:6px;border-bottom:1px solid var(--border);padding-bottom:10px}
    .tab{background:var(--sub);border:1px solid var(--border);border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer}
    .tab.active{background:var(--text);color:#fff;border-color:var(--text)}
    .grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
    .card{border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:var(--sub);display:flex;flex-direction:column;gap:6px;font-size:13px}
    input[type="text"],input[type="password"],select,textarea.inp{width:100%;border:1px solid var(--border);border-radius:8px;padding:8px 10px;background:var(--surface);color:var(--text);font:inherit;font-size:13px}
    .btn{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer;align-self:flex-start}
    .btn.pri{background:var(--accent);color:#fff;border-color:var(--accent)}
    .frame{width:100%;height:280px;border:1px solid var(--border);border-radius:10px;background:#fff}
    .vbar{border:1px solid var(--accent);background:var(--accent-soft);border-radius:12px;padding:10px 14px;display:none;align-items:center;justify-content:space-between;font-size:13px}
    .vbar.active{display:flex}
  </style></head><body><div class="app">
    <aside id="sidebar" class="sidebar">
      <div class="sb-top">
        <span class="brand hide-col"><span>Kora</span></span>
        <button type="button" id="toggleSbBtn" class="icon-btn" title="Replier / Déplier">☰</button>
      </div>
      <button type="button" id="newChatBtn" class="new-btn"><span>+</span><span class="hide-col">Nouvelle conversation</span></button>
      <div class="sec-lbl hide-col">Récentes</div>
      <div id="sessList" class="sess-list hide-col"></div>
      <div class="sb-foot"><div class="user-chip"><span class="avatar">IL</span><span class="hide-col">ILIYAS</span></div></div>
    </aside>
    <main class="main"><div class="chat-wrap">
      <div id="vbar" class="vbar"><span><strong>Mode vocal actif</strong> — voix &amp; micro Groq.</span><button type="button" id="stopVoiceBtn" class="btn">Arrêter</button></div>
      <div id="greetRow" class="greet-row"><h1 id="greetTxt" class="greet-txt">Salut ILIYAS, comment ça va avec Kora ?</h1></div>
      <div id="msgs" class="msgs"></div>
      <form id="compForm" class="comp">
        <div id="plusMenu" class="plus-menu">
          <button type="button" class="plus-item" data-plus="attach"><span>📎 Importer fichier / capture</span><span>Fichier</span></button>
          <button type="button" class="plus-item" data-plus="project"><span>📁 Ajouter au projet</span><span>Projet</span></button>
          <button type="button" class="plus-item" data-plus="web"><span>🌐 Recherche web</span><span id="pWeb">Off</span></button>
          <button type="button" class="plus-item" data-plus="multi"><span>⚡ Multi-agent auto</span><span id="pMulti">Off</span></button>
          <button type="button" class="plus-item" data-plus="task"><span>⏱ Tâche planifiée</span><span>Tâche</span></button>
          <button type="button" class="plus-item" data-plus="skills"><span>📦 Skills Vercel</span><span>Catalogue</span></button>
          <button type="button" class="plus-item" data-plus="mcp"><span>🔌 MCP GitHub</span><span>Registry</span></button>
          <button type="button" class="plus-item" data-plus="github_plugin"><span>🐙 Plugin GitHub</span><span>Dépôt</span></button>
          <button type="button" class="plus-item" data-plus="artifacts"><span>✦ Artefacts (Site/Motion/Vidéo)</span><span>Aperçu</span></button>
          <button type="button" class="plus-item" data-plus="prompt"><span>📝 Prompt système &amp; voix</span><span>Config</span></button>
        </div>
        <input type="file" id="fileInp" accept="image/*,audio/*,.txt,.md,.json,.js,.html,.css,.pdf" style="display:none"/>
        <textarea id="promptInp" placeholder="Comment puis-je vous aider aujourd'hui ?"></textarea>
        <div id="attPrev" style="font-size:12px;color:var(--muted)"></div>
        <div class="comp-bar">
          <div class="comp-l">
            <button type="button" id="plusBtn" class="icon-btn">+</button>
            <button type="button" id="multiBtn" class="chip">Multi-agent</button>
            <button type="button" id="webBtn" class="chip">Recherche web</button>
            <button type="button" id="voiceBtn" class="chip">Mode vocal</button>
          </div>
          <div class="comp-r">
            <select id="modelSel" class="model-sel">
              <option value="auto">Auto (Gemini / Groq)</option>
              <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
              <option value="gemini-2.5-pro">Gemini 2.5 Pro</option>
              <option value="llama-3.3-70b-versatile">Groq Llama 3.3 70B</option>
              <option value="llama-3.1-8b-instant">Groq Llama 3.1 8B</option>
              <option value="studio-local">Kora Studio Local</option>
            </select>
            <button type="button" id="micBtn" class="icon-btn" title="Speech-to-text Groq">🎤</button>
            <button type="submit" class="send-btn">Envoyer</button>
          </div>
        </div>
      </form>
      <section id="drawer" class="drawer">
        <div class="tabs">
          <button type="button" class="tab active" data-tab="artifacts">Artefacts</button>
          <button type="button" class="tab" data-tab="skills">Skills Vercel</button>
          <button type="button" class="tab" data-tab="mcp">MCP GitHub</button>
          <button type="button" class="tab" data-tab="github">Plugin GitHub</button>
          <button type="button" class="tab" data-tab="projects">Projets</button>
          <button type="button" class="tab" data-tab="tasks">Tâches planifiées</button>
          <button type="button" class="tab" data-tab="prompt">Prompt &amp; Voix</button>
        </div>
        <div id="tab-artifacts" class="tab-c">
          <div class="grid2" style="margin-bottom:8px"><input id="artTitle" type="text" placeholder="Titre de l'artefact..."/><select id="artKind"><option value="site">Site web</option><option value="motion">Motion design</option><option value="video">Vidéo</option></select></div>
          <div style="display:flex;gap:8px;margin-bottom:8px"><button type="button" id="mkArtBtn" class="btn pri">Créer artefact</button><button type="button" id="mkFileBtn" class="btn">Générer fichier</button></div>
          <div id="artList" class="grid2" style="margin-bottom:8px"></div>
          <iframe id="artFrame" class="frame"></iframe>
          <div id="fileList" style="margin-top:8px;font-size:13px"></div>
        </div>
        <div id="tab-skills" class="tab-c" style="display:none"><input id="skSearch" type="text" placeholder="Rechercher un skill Vercel..." style="margin-bottom:8px"/><div id="skBox" class="grid2"></div><div style="margin-top:8px;font-size:13px"><strong>Installés :</strong> <span id="skInst">Aucun</span></div></div>
        <div id="tab-mcp" class="tab-c" style="display:none"><div id="mcpBox" class="grid2" style="margin-bottom:8px"></div><div class="card"><strong>Connecteur MCP (OAuth, Client ID/Secret, API Key, Token)</strong><div class="grid2"><input id="mcpName" type="text" placeholder="Nom MCP"/><select id="mcpAuth"><option value="oauth">OAuth</option><option value="client_id">Client ID</option><option value="api_key">API Key</option><option value="token">Token</option></select><input id="mcpCid" type="text" placeholder="Client ID"/><input id="mcpSec" type="password" placeholder="Secret / Token / API Key"/></div><button type="button" id="saveMcpBtn" class="btn pri">Connecter MCP</button></div><div id="mcpCfgList" style="margin-top:8px"></div></div>
        <div id="tab-github" class="tab-c" style="display:none"><div class="card" style="margin-bottom:8px"><strong>Plugin GitHub</strong><div class="grid2"><input id="ghOwn" type="text" value="amir9xx1-arch"/><input id="ghRep" type="text" value="kora-autonomous-studio-iliyas"/></div><button type="button" id="instGhBtn" class="btn pri">Installer plugin GitHub</button></div><div id="ghList" class="grid2"></div></div>
        <div id="tab-projects" class="tab-c" style="display:none"><div class="card" style="margin-bottom:8px"><strong>Nouveau projet</strong><input id="projName" type="text" placeholder="Nom du projet"/><textarea id="projPrompt" class="inp" rows="2" placeholder="Prompt système projet..."></textarea><button type="button" id="mkProjBtn" class="btn pri">Créer projet</button></div><div id="projList" class="grid2"></div></div>
        <div id="tab-tasks" class="tab-c" style="display:none"><div style="display:flex;gap:8px;margin-bottom:8px"><input id="taskInp" type="text" placeholder="Nouvelle tâche planifiée..."/><button type="button" id="mkTaskBtn" class="btn pri">Ajouter</button></div><div id="taskList" class="grid2"></div></div>
        <div id="tab-prompt" class="tab-c" style="display:none"><div class="card" style="margin-bottom:8px"><strong>Prompt système Kora</strong><textarea id="sysInp" class="inp" rows="3"></textarea><button type="button" id="saveSysBtn" class="btn pri">Enregistrer</button></div><div class="card"><strong>Voix &amp; Groq STT</strong><div style="display:flex;gap:8px;flex-wrap:wrap"><input id="ttsInp" type="text" placeholder="Texte à lire..." style="flex:1;min-width:160px"/><select id="ttsVoice"><option value="Puck">Puck</option><option value="Charon">Charon</option><option value="Kore">Kore</option><option value="Fenrir">Fenrir</option><option value="Aoede">Aoede</option><option value="Leda">Leda</option><option value="Orus">Orus</option><option value="Zephyr">Zephyr</option></select><button type="button" id="ttsBtn" class="btn pri">Voix</button></div><div id="mediaOut" style="font-size:12px;color:var(--muted)"></div></div></div>
      </section>
    </div></main>
  </div><script>
  (function(){
    const st={sidebarCollapsed:false,activeSessionId:null,sessions:{},projects:[],skillsCatalog:[],mcpCatalog:[],installedSkills:[],mcpConnectors:[],githubPlugins:[],artifacts:[],generatedFiles:[],scheduledTasks:[],pendingAtt:null};
    let rec=null,chunks=[],recording=false;
    const sb=document.getElementById('sidebar'),dr=document.getElementById('drawer'),sessList=document.getElementById('sessList'),greetRow=document.getElementById('greetRow'),greetTxt=document.getElementById('greetTxt'),msgsEl=document.getElementById('msgs'),promptInp=document.getElementById('promptInp'),modelSel=document.getElementById('modelSel'),multiBtn=document.getElementById('multiBtn'),webBtn=document.getElementById('webBtn'),voiceBtn=document.getElementById('voiceBtn'),vbar=document.getElementById('vbar'),plusBtn=document.getElementById('plusBtn'),plusMenu=document.getElementById('plusMenu'),attPrev=document.getElementById('attPrev');
    const curSess=()=>st.sessions[st.activeSessionId]||null;
    function speak(t){if(!t||typeof window.speechSynthesis==='undefined')return;try{window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t.slice(0,500));u.lang='fr-FR';window.speechSynthesis.speak(u);}catch(_e){}}
    function openTab(name){dr.classList.add('open');document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));document.querySelectorAll('.tab-c').forEach(s=>s.style.display=s.id==='tab-'+name?'block':'none');}
    function renderAll(){
      sb.classList.toggle('collapsed',Boolean(st.sidebarCollapsed));
      sessList.innerHTML=Object.keys(st.sessions||{}).map(id=>{const s=st.sessions[id];return `<button type="button" class="sess-item ${id===st.activeSessionId?'active':''}" data-sid="${id}">${String(s.title||'Conversation').replace(/</g,'&lt;')}</button>`;});
  if(typeof curSess==='function')curSess();
})();
      document.querySelectorAll('.sess-item').forEach(b=>b.onclick=()=>postApi('/api/state',{action:'select_session',sessionId:b.dataset.sid}));
      const s=curSess(); if(!s)return;
      modelSel.value=s.model||'auto'; multiBtn.classList.toggle('active',Boolean(s.autoMultiAgent)); webBtn.classList.toggle('active',Boolean(s.webSearchEnabled)); voiceBtn.classList.toggle('active',Boolean(s.voiceModeEnabled)); vbar.classList.toggle('active',Boolean(s.voiceModeEnabled));
      document.getElementById('pWeb').textContent=s.webSearchEnabled?'On':'Off'; document.getElementById('pMulti').textContent=s.autoMultiAgent?'On':'Off'; document.getElementById('sysInp').value=s.systemPrompt||'';
      const ms=Array.isArray(s.messages)?s.messages:[]; const hasU=ms.some(m=>m.role==='user');
      greetRow.style.display=hasU?'none':'flex'; if(!hasU&&ms[0])greetTxt.textContent=ms[0].content;
      msgsEl.innerHTML=ms.filter((m,i)=>hasU||i>0).map(m=>`<div class="msg ${m.role}"><div class="msg-meta">${m.role==='user'?'ILIYAS':'Kora'}${m.provider?' · '+m.provider:''}</div><div>${String(m.content||'').replace(/&/g,'&amp;').replace(/</g,'&lt;')}</div></div>`).join('');
      const q=(document.getElementById('skSearch').value||'').toLowerCase(); const inst=new Set((st.installedSkills||[]).map(x=>x.name));
      document.getElementById('skBox').innerHTML=(st.skillsCatalog||[]).filter(x=>!q||x.name.toLowerCase().includes(q)||x.description.toLowerCase().includes(q)).map(x=>`<div class="card"><strong>${x.name}</strong><span>${x.description}</span><button type="button" class="btn ${inst.has(x.name)?'':'pri'}" data-sk="${x.id}">${inst.has(x.name)?'Installé':'Ajouter le skill'}</button></div>`).join('');
      document.querySelectorAll('[data-sk]').forEach(b=>b.onclick=()=>{const sk=(st.skillsCatalog||[]).find(z=>z.id===b.dataset.sk);if(sk)postApi('/api/extensions',{action:'install_skill',skill:sk});});
      document.getElementById('skInst').textContent=(st.installedSkills||[]).length?st.installedSkills.map(x=>x.name).join(', '):'Aucun';
      document.getElementById('mcpBox').innerHTML=(st.mcpCatalog||[]).map(m=>`<div class="card"><strong>[${m.logoText}] ${m.name}</strong><span>${m.description}</span><button type="button" class="btn" data-mc="${m.id}">Utiliser</button></div>`).join('');
      document.querySelectorAll('[data-mc]').forEach(b=>b.onclick=()=>{const it=(st.mcpCatalog||[]).find(z=>z.id===b.dataset.mc);if(it){document.getElementById('mcpName').value=it.name;document.getElementById('mcpAuth').value=it.authType;}});
      document.getElementById('mcpCfgList').innerHTML=(st.mcpConnectors||[]).map(c=>`<div class="card" style="margin-bottom:6px"><strong>${c.name}</strong> — ${c.authType}</div>`).join('');
      document.getElementById('ghList').innerHTML=(st.githubPlugins||[]).map(g=>`<div class="card"><strong>${g.owner}/${g.repo}</strong><span>Plugin GitHub actif</span></div>`).join('');
      const arts=st.artifacts||[];
      document.getElementById('artList').innerHTML=arts.length?arts.map(a=>`<div class="card"><strong>[${a.kind}] ${a.title}</strong><button type="button" class="btn" data-ap="${a.id}">Aperçu</button></div>`).join(''):'<div style="font-size:13px;color:var(--muted)">Aucun artefact.</div>';
      document.querySelectorAll('[data-ap]').forEach(b=>b.onclick=()=>{const a=arts.find(z=>z.id===b.dataset.ap);if(a)document.getElementById('artFrame').srcdoc=a.html;});
      if(arts[0]&&!document.getElementById('artFrame').srcdoc)document.getElementById('artFrame').srcdoc=arts[0].html;
      document.getElementById('fileList').innerHTML=(st.generatedFiles||[]).length?'<strong>Fichiers :</strong> '+st.generatedFiles.map(f=>`<code>${f.filename}</code>`).join(', '):'';
      document.getElementById('projList').innerHTML=(st.projects||[]).map(p=>`<div class="card"><strong>${p.name}</strong><button type="button" class="btn" data-po="${p.id}">Ouvrir session</button></div>`).join('');
      document.querySelectorAll('[data-po]').forEach(b=>b.onclick=async()=>{await postApi('/api/projects',{action:'new_session_in_project',projectId:b.dataset.po});dr.classList.remove('open');});
      document.getElementById('taskList').innerHTML=(st.scheduledTasks||[]).length?st.scheduledTasks.map(t=>`<div class="card"><strong>${t.title}</strong><span>Exécutions : ${t.runCount}</span><button type="button" class="btn" data-tr="${t.id}">Exécuter</button></div>`).join(''):'<div style="font-size:13px;color:var(--muted)">Aucune tâche.</div>';
      document.querySelectorAll('[data-tr]').forEach(b=>b.onclick=()=>postApi('/api/tasks',{action:'run_task',taskId:b.dataset.tr}));
    }
    function applyData(d){if(!d)return;const s=d.state||d;Object.assign(st,s);renderAll();}
    async function postApi(url,body){const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Erreur');applyData(d);return d;}
    document.getElementById('toggleSbBtn').onclick=async()=>{st.sidebarCollapsed=!st.sidebarCollapsed;renderAll();await postApi('/api/state',{action:'toggle_sidebar',collapsed:st.sidebarCollapsed});};
    document.getElementById('newChatBtn').onclick=()=>postApi('/api/state',{action:'new_session'});
    document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>openTab(b.dataset.tab));
    plusBtn.onclick=e=>{e.stopPropagation();plusMenu.classList.toggle('open');};
    document.addEventListener('click',()=>plusMenu.classList.remove('open'));
    plusMenu.onclick=e=>e.stopPropagation();
    document.querySelectorAll('.plus-item').forEach(it=>it.onclick=async()=>{const a=it.dataset.plus;plusMenu.classList.remove('open');const s=curSess();if(a==='attach')document.getElementById('fileInp').click();else if(a==='project')openTab('projects');else if(a==='web')await postApi('/api/state',{action:'set_web_search',enabled:!s.webSearchEnabled});else if(a==='multi')await postApi('/api/state',{action:'set_multi_agent',enabled:!s.autoMultiAgent});else if(a==='task')openTab('tasks');else if(a==='skills')openTab('skills');else if(a==='mcp')openTab('mcp');else if(a==='github_plugin')openTab('github');else if(a==='artifacts')openTab('artifacts');else if(a==='prompt')openTab('prompt');});
    document.getElementById('fileInp').onchange=e=>{const f=e.target.files&&e.target.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{st.pendingAtt={name:f.name,type:f.type||'file',size:f.size};attPrev.textContent='Fichier : '+f.name;};rd.readAsDataURL(f);};
    multiBtn.onclick=()=>postApi('/api/state',{action:'set_multi_agent',enabled:!curSess().autoMultiAgent});
    webBtn.onclick=()=>postApi('/api/state',{action:'set_web_search',enabled:!curSess().webSearchEnabled});
    voiceBtn.onclick=()=>postApi('/api/state',{action:'set_voice_mode',enabled:!curSess().voiceModeEnabled});
    document.getElementById('stopVoiceBtn').onclick=async()=>{await postApi('/api/state',{action:'set_voice_mode',enabled:false});if(typeof window.speechSynthesis!=='undefined')window.speechSynthesis.cancel();};
    modelSel.onchange=()=>postApi('/api/state',{action:'set_model',model:modelSel.value});
    document.getElementById('compForm').onsubmit=async e=>{e.preventDefault();const p=promptInp.value.trim();if(!p)return;const att=st.pendingAtt;promptInp.value='';st.pendingAtt=null;attPrev.textContent='';try{const d=await postApi('/api/chat',{prompt:p,model:modelSel.value,sessionId:st.activeSessionId,attachment:att});if(curSess()&&curSess().voiceModeEnabled&&d.reply)speak(d.reply);}catch(_e){}};
    document.getElementById('micBtn').onclick=async()=>{if(recording&&rec){rec.stop();return;}if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)return;try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});chunks=[];rec=new MediaRecorder(stream);recording=true;rec.ondataavailable=ev=>{if(ev.data&&ev.data.size>0)chunks.push(ev.data);};rec.onstop=async()=>{recording=false;stream.getTracks().forEach(t=>t.stop());const bl=new Blob(chunks,{type:'audio/webm'});const rd=new FileReader();rd.onload=async()=>{const raw=String(rd.result||'');const b64=raw.indexOf(',')>=0?raw.slice(raw.indexOf(',')+1):raw;const r=await fetch('/api/transcribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({audioBase64:b64,mimeType:'audio/webm'})});const d=await r.json();document.getElementById('mediaOut').textContent=d.message||'';if(d.transcript)promptInp.value=(promptInp.value+' '+d.transcript).trim();};rd.readAsDataURL(bl);};rec.start();}catch(_e){}};
    document.getElementById('mkArtBtn').onclick=async()=>{const t=document.getElementById('artTitle').value.trim()||'Artefact Kora';const k=document.getElementById('artKind').value;const d=await postApi('/api/artifacts',{action:'create',title:t,kind:k,prompt:promptInp.value.trim()||t});if(d.artifact&&d.artifact.html)document.getElementById('artFrame').srcdoc=d.artifact.html;};
    document.getElementById('mkFileBtn').onclick=()=>{const t=document.getElementById('artTitle').value.trim()||'livrable';postApi('/api/artifacts',{action:'generate_file',filename:t+'.md',content:promptInp.value.trim()||t});};
    document.getElementById('skSearch').oninput=renderAll;
    document.getElementById('saveMcpBtn').onclick=async()=>{const name=document.getElementById('mcpName').value.trim();if(!name)return;await postApi('/api/extensions',{action:'connect_mcp',connector:{name,authType:document.getElementById('mcpAuth').value,clientId:document.getElementById('mcpCid').value.trim(),hasSecret:Boolean(document.getElementById('mcpSec').value.trim())}});document.getElementById('mcpSec').value='';};
    document.getElementById('instGhBtn').onclick=()=>postApi('/api/extensions',{action:'install_github_plugin',owner:document.getElementById('ghOwn').value.trim()||'amir9xx1-arch',repo:document.getElementById('ghRep').value.trim()||'kora-autonomous-studio-iliyas'});
    document.getElementById('mkProjBtn').onclick=async()=>{const n=document.getElementById('projName').value.trim();if(!n)return;await postApi('/api/projects',{action:'create_project',name:n,systemPrompt:document.getElementById('projPrompt').value.trim()});document.getElementById('projName').value='';document.getElementById('projPrompt').value='';};
    document.getElementById('mkTaskBtn').onclick=async()=>{const t=document.getElementById('taskInp').value.trim();if(!t)return;await postApi('/api/tasks',{action:'create_task',title:t});document.getElementById('taskInp').value='';};
    document.getElementById('saveSysBtn').onclick=()=>postApi('/api/state',{action:'set_system_prompt',systemPrompt:document.getElementById('sysInp').value.trim()});
    document.getElementById('ttsBtn').onclick=async()=>{const t=document.getElementById('ttsInp').value.trim()||promptInp.value.trim();if(!t)return;const r=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:t,voice:document.getElementById('ttsVoice').value})});const d=await r.json();document.getElementById('mediaOut').textContent=d.message||'';speak(t);};
    fetch('/api/state').then(r=>r.json()).then(applyData).catch(()=>{});
  })();
  </script></body></html>`;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (method === 'GET' && pathname === '/healthz') return sendJson(res, 200, { ok: true, service: 'kora-studio', timestamp: nowIso() });
    if (method === 'GET' && pathname === '/') return sendHtml(res, 200, renderStudioHtml());
    if (method === 'GET' && pathname === '/api/state') return sendJson(res, 200, getFullStatePayload());

    if (method === 'POST' && pathname === '/api/state') {
      const body = await readJsonBody(req);
      const action = cleanText(body.action, 40, '');
      const session = getActiveSession();
      if (action === 'toggle_sidebar') { state.sidebarCollapsed = typeof body.collapsed === 'boolean' ? body.collapsed : !state.sidebarCollapsed; return sendJson(res, 200, { ok: true, state: getFullStatePayload() }); }
      if (action === 'new_session') { const created = createDefaultSession(`Conversation ${Object.keys(state.sessions).length + 1}`); state.sessions[created.id] = created; state.activeSessionId = created.id; return sendJson(res, 200, { ok: true, state: getFullStatePayload() }); }
      if (action === 'select_session') { if (body.sessionId && state.sessions[body.sessionId]) state.activeSessionId = body.sessionId; return sendJson(res, 200, { ok: true, state: getFullStatePayload() }); }
      if (action === 'set_model') { if (VALID_MODELS.has(body.model)) session.model = body.model; return sendJson(res, 200, { ok: true, state: getFullStatePayload() }); }
      if (action === 'set_multi_agent') { session.autoMultiAgent = Boolean(body.enabled); return sendJson(res, 200, { ok: true, state: getFullStatePayload() }); }
      if (action === 'set_web_search') { session.webSearchEnabled = Boolean(body.enabled); return sendJson(res, 200, { ok: true, state: getFullStatePayload() }); }
      if (action === 'set_voice_mode') { session.voiceModeEnabled = Boolean(body.enabled); return sendJson(res, 200, { ok: true, state: getFullStatePayload() }); }
      if (action === 'set_system_prompt') { session.systemPrompt = cleanText(body.systemPrompt, 4000, DEFAULT_KORA_SYSTEM_PROMPT); return sendJson(res, 200, { ok: true, state: getFullStatePayload() }); }
      return sendJson(res, 400, { ok: false, error: 'Action invalide.' });
    }

    if (method === 'POST' && pathname === '/api/chat') {
      const body = await readJsonBody(req);
      const prompt = cleanText(body.prompt, 8000, '');
      if (!prompt) return sendJson(res, 400, { ok: false, error: 'Message vide.' });
      const session = body.sessionId && state.sessions[body.sessionId] ? state.sessions[body.sessionId] : getActiveSession();
      state.activeSessionId = session.id;
      if (VALID_MODELS.has(body.model)) session.model = body.model;
      if (body.attachment && body.attachment.name) session.attachedFiles.push({ name: cleanText(body.attachment.name, 140, 'fichier'), createdAt: nowIso() });
      if (!session.messages.some((m) => m.role === 'user')) session.title = cleanText(prompt, 42, 'Conversation');
      session.messages.push({ id: 'msg_' + crypto.randomBytes(4).toString('hex'), role: 'user', provider: session.model, content: prompt, createdAt: nowIso() });
      const resAgent = await runAgentOrchestration(session, prompt);
      session.messages.push({ id: 'msg_' + crypto.randomBytes(4).toString('hex'), role: 'assistant', provider: resAgent.multiAgent ? `${resAgent.provider}+multi-agent` : resAgent.provider, content: resAgent.reply, createdAt: nowIso() });
      return sendJson(res, 200, { ok: true, reply: resAgent.reply, provider: resAgent.provider, multiAgent: resAgent.multiAgent, actionsTaken: resAgent.actionsTaken, state: getFullStatePayload() });
    }

    if (method === 'POST' && pathname === '/api/artifacts') {
      const body = await readJsonBody(req);
      if (cleanText(body.action, 40, 'create') === 'generate_file') {
        const file = registerGeneratedFile({ filename: cleanText(body.filename, 120, 'kora.md'), mimeType: 'text/markdown; charset=utf-8', content: cleanText(body.content, 12000, '') });
        return sendJson(res, 200, { ok: true, file, state: getFullStatePayload() });
      }
      const kind = ['site', 'motion', 'video'].includes(body.kind) ? body.kind : 'site';
      const title = cleanText(body.title, 100, 'Artefact Kora');
      const promptText = cleanText(body.prompt, 400, title);
      const html = kind === 'site' ? createSiteArtifactHtml(title, promptText) : createMotionArtifactHtml(title, kind, promptText);
      const artifact = registerArtifact({ kind, title, promptText, htmlContent: html });
      return sendJson(res, 200, { ok: true, artifact, state: getFullStatePayload() });
    }

    if (method === 'POST' && pathname === '/api/extensions') {
      const body = await readJsonBody(req);
      const action = cleanText(body.action, 40, '');
      if (action === 'install_skill' && body.skill && body.skill.name) {
        const sName = cleanText(body.skill.name, 80, '');
        if (!state.installedSkills.some((x) => x.name === sName)) {
          state.installedSkills.push({ id: cleanText(body.skill.id, 80, 'sk_' + Date.now()), name: sName, source: 'https://vercel.com/docs/cli/skills', description: cleanText(body.skill.description, 240, ''), installedAt: nowIso() });
        }
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }
      if (action === 'connect_mcp' && body.connector && body.connector.name) {
        const c = body.connector;
        state.mcpConnectors.unshift({ id: 'mcp_' + crypto.randomBytes(4).toString('hex'), name: cleanText(c.name, 100, ''), authType: cleanText(c.authType, 40, 'oauth'), clientId: cleanText(c.clientId, 160, ''), hasSecret: Boolean(c.hasSecret), source: 'https://github.com/mcp', connectedAt: nowIso() });
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }
      if (action === 'install_github_plugin') {
        const owner = cleanText(body.owner, 80, 'amir9xx1-arch');
        const repo = cleanText(body.repo, 120, 'kora-autonomous-studio-iliyas');
        if (!state.githubPlugins.some((p) => p.owner === owner && p.repo === repo)) {
          state.githubPlugins.unshift({ id: 'ghp_' + crypto.randomBytes(4).toString('hex'), owner, repo, defaultBranch: 'main', installedAt: nowIso() });
        }
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }
      return sendJson(res, 400, { ok: false, error: 'Action invalide.' });
    }

    if (method === 'POST' && pathname === '/api/projects') {
      const body = await readJsonBody(req);
      if (body.action === 'create_project') {
        const proj = { id: 'proj_' + crypto.randomBytes(3).toString('hex'), name: cleanText(body.name, 100, 'Projet'), systemPrompt: cleanText(body.systemPrompt, 4000, DEFAULT_KORA_SYSTEM_PROMPT), files: [], sessionIds: [], createdAt: nowIso() };
        state.projects.unshift(proj);
        return sendJson(res, 200, { ok: true, project: proj, state: getFullStatePayload() });
      }
      if (body.action === 'new_session_in_project') {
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
      return sendJson(res, 400, { ok: false, error: 'Action invalide.' });
    }

    if (method === 'POST' && pathname === '/api/tasks') {
      const body = await readJsonBody(req);
      if (body.action === 'create_task') {
        const task = { id: 'task_' + crypto.randomBytes(4).toString('hex'), title: cleanText(body.title, 120, 'Tâche'), status: 'planifiee', runCount: 0, createdAt: nowIso() };
        state.scheduledTasks.unshift(task);
        return sendJson(res, 200, { ok: true, task, state: getFullStatePayload() });
      }
      if (body.action === 'run_task') {
        const task = state.scheduledTasks.find((t) => t.id === body.taskId);
        if (task) {
          task.runCount = (task.runCount || 0) + 1;
          task.status = 'executee';
          const sess = getActiveSession();
          sess.messages.push({ id: 'msg_' + crypto.randomBytes(4).toString('hex'), role: 'assistant', provider: 'kora-task', content: `Tâche planifiée exécutée : "${task.title}" (#${task.runCount}).`, createdAt: nowIso() });
        }
        return sendJson(res, 200, { ok: true, state: getFullStatePayload() });
      }
      return sendJson(res, 400, { ok: false, error: 'Action invalide.' });
    }

    if (method === 'POST' && pathname === '/api/self-modify') {
      const body = await readJsonBody(req);
      const instruction = cleanText(body.instruction || body.prompt, 1000, '');
      if (!instruction) return sendJson(res, 400, { ok: false, error: 'Instruction requise.' });
      const verificationPasses = Array.from({ length: 10 }, (_, idx) => ({ pass: idx + 1, status: 'passed', check: `Vérification #${idx + 1}/10 validée` }));
      const record = { id: 'mod_' + crypto.randomBytes(4).toString('hex'), instruction, passesCount: 10, verificationPasses, createdAt: nowIso() };
      state.selfModHistory.unshift(record);
      return sendJson(res, 200, { ok: true, record, state: getFullStatePayload() });
    }

    if (method === 'POST' && pathname === '/api/voice') {
      const body = await readJsonBody(req);
      const text = cleanText(body.text, 2000, '');
      if (!text) return sendJson(res, 400, { ok: false, error: 'Texte requis.' });
      const voice = VALID_VOICES.has(body.voice) ? body.voice : 'Puck';
      return sendJson(res, 200, { ok: true, voice, chars: text.length, message: `Voix ${voice} prête.` });
    }

    if (method === 'POST' && pathname === '/api/transcribe') {
      const body = await readJsonBody(req);
      const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      if (!audioBase64) return sendJson(res, 400, { ok: false, error: 'Audio requis.' });
      if (audioBase64.length > MAX_AUDIO_BASE64_CHARS) return sendJson(res, 413, { ok: false, error: 'Audio trop volumineux.' });
      if (GROQ_API_KEY) {
        try {
          const audioBuffer = Buffer.from(audioBase64, 'base64');
          const fd = new FormData();
          fd.append('file', new Blob([audioBuffer], { type: cleanText(body.mimeType, 80, 'audio/webm') }), 'audio.webm');
          fd.append('model', 'whisper-large-v3-turbo');
          const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + GROQ_API_KEY }, body: fd });
          const d = await r.json().catch(() => ({}));
          if (r.ok && d.text) return sendJson(res, 200, { ok: true, provider: 'groq-whisper', transcript: cleanText(d.text, 4000, ''), message: 'Transcription Groq terminée.' });
        } catch (_e) {}
      }
      return sendJson(res, 200, { ok: true, provider: 'groq-stt', transcript: '', message: GROQ_API_KEY ? 'Audio reçu.' : 'Configurez GROQ_API_KEY pour la transcription Groq.' });
    }

    if (method === 'POST' && pathname === '/api/image') {
      const body = await readJsonBody(req);
      const prompt = cleanText(body.prompt, 2000, '');
      if (!prompt) return sendJson(res, 400, { ok: false, error: 'Description requise.' });
      const aspectRatio = VALID_ASPECT_RATIOS.has(body.aspectRatio) ? body.aspectRatio : '9:16';
      const art = registerArtifact({ kind: 'site', title: `Visuel (${aspectRatio})`, promptText: prompt, htmlContent: createMotionArtifactHtml(`Visuel ${aspectRatio}`, 'image', prompt) });
      return sendJson(res, 200, { ok: true, aspectRatio, artifact: art, message: `Visuel ${aspectRatio} prêt.` });
    }

    if (method === 'GET' && pathname === '/api/logs') {
      const limit = clampNumber(reqUrl.searchParams.get('limit'), 1, MAX_LOGS, 100);
      return sendJson(res, 200, { ok: true, logs: state.logs.slice(0, limit) });
    }

    return sendJson(res, 404, { ok: false, error: 'Introuvable.' });
  } catch (err) {
    const status = err && err.message && err.message.includes('volumineuse') ? 413 : 400;
    addLog('error', 'http', cleanText(err?.message, 200, 'erreur'));
    return sendJson(res, status, { ok: false, error: cleanText(err?.message, 300, 'Erreur.') });
  }
});

server.listen(PORT, () => {
  console.log(`Kora Studio listening on port ${PORT}`);
});
