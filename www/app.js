'use strict';
const $ = s => document.querySelector(s), LS = localStorage;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'addon';
const rnd = n => Math.floor(Math.random() * n);
const SYS = 'Eres un experto en add-ons de Minecraft Bedrock (manifest, items, bloques, entidades, recetas, scripts, .geo.json). Responde en español, breve. Cuando entregues un archivo, usa un bloque de código cuya PRIMERA línea sea "// ruta: BP/items/ejemplo.json" (BP = behavior pack, RP = resource pack).';
let P = JSON.parse(LS.af_p || '[]'), cur = null;
const DEF = 'gemini-3.5-flash-lite', BASE = [DEF, 'gemini-3.5-flash'];
if (!LS.af_m || /2\.5/.test(LS.af_m)) LS.af_m = DEF;               // migra modelos eliminados
if (LS.af_mm && /2\.5/.test(LS.af_mm)) LS.removeItem('af_mm');
const models = () => { let l; try { l = JSON.parse(LS.af_l || 'null'); } catch (e) { } return (l && l.length ? l : BASE).filter(m => !/2\.5/.test(m)); };
const model = () => LS.af_mm || LS.af_m;
const ICO = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
const save = () => LS.af_p = JSON.stringify(P);
const proj = () => P.find(p => p.id === cur);

/* ---------- proyectos ---------- */
function ensure(name) {
  let p = proj();
  if (!p) { p = { id: Date.now() + '', name: name || 'Nuevo proyecto', files: {}, chat: [] }; P.unshift(p); cur = p.id; save(); drawProj(); }
  return p;
}
function drawProj() {
  $('#projects').innerHTML = P.map(p => `<li class="${p.id === cur ? 'on' : ''}" data-id="${p.id}"><span>${esc(p.name)}</span><button data-del="${p.id}" aria-label="Borrar">${ICO('x')}</button></li>`).join('') || '<li><span style="color:var(--mu)">Sin proyectos aún</span></li>';
}
$('#projects').onclick = e => {
  const d = (e.target.closest('[data-del]') || { dataset: {} }).dataset.del;
  if (d) { if (confirm('¿Borrar este proyecto?')) { P = P.filter(p => p.id !== d); if (cur === d) cur = null; save(); drawProj(); show(); } return; }
  const li = e.target.closest('li[data-id]');
  if (li) { cur = li.dataset.id; drawProj(); show(); document.body.classList.remove('open'); }
};

/* ---------- render de mensajes ---------- */
const hl = c => esc(c).replace(/(\/\/.*)|("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\b\d+(?:\.\d+)?\b)/g,
  (m, cm, st, col, kw, nu) => cm ? `<span class="c">${cm}</span>` : st ? `<span class="${col ? 'k' : 's'}">${st}</span>${col || ''}` : kw ? `<span class="b2">${kw}</span>` : `<span class="n">${nu}</span>`);
function fmt(t) {
  return t.split('```').map((s, i) => {
    if (i % 2 === 0) return `<p>${esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\n/g, '<br>')}</p>`;
    const code = s.replace(/^\w*\n/, '').replace(/\n$/, ''), m = code.match(/^\/\/\s*ruta:\s*(\S+)/);
    return `<div class="code"><div class="bar"><span>${m ? esc(m[1]) : 'código'}</span><span><button data-c>Copiar</button>${m ? '<button data-s>Guardar</button>' : ''}</span></div><pre>${hl(code)}</pre></div>`;
  }).join('');
}
function el(m) {
  const d = document.createElement('div'); d.className = 'msg ' + (m.r === 'u' ? 'u' : 'b');
  d.innerHTML = m.r === 'tex' ? `<p>${esc(m.t)}</p><img class="px" src="${m.src}" alt="textura">` : m.r === 'u' ? `<p>${esc(m.t).replace(/\n/g, '<br>')}</p>` : fmt(m.t);
  return d;
}
function show() {
  const c = $('#chat'), p = proj(); c.innerHTML = '';
  if (!p || !p.chat.length) c.innerHTML = `<div class="hero"><div class="logo">${ICO('spark')}</div><h1>¿Qué add-on creamos hoy?</h1><div class="chips"><button data-q="addon">${ICO('spark')}Nuevo add-on</button><button data-q="tex">${ICO('grid')}Textura 16x16</button><button data-q="geo">${ICO('cube')}Modelo 3D</button></div></div>`;
  else p.chat.forEach(m => c.append(el(m)));
  c.scrollTop = c.scrollHeight;
}
function add(m) {
  const p = ensure(m.r === 'u' ? m.t.slice(0, 24) : undefined); p.chat.push(m); save();
  const c = $('#chat'); if (p.chat.length === 1) c.innerHTML = ''; c.append(el(m)); c.scrollTop = c.scrollHeight;
}
const bot = t => add({ r: 'b', t });
$('#chat').onclick = e => {
  const b = e.target, q = b.closest('[data-q]');
  if (q) return ACT[q.dataset.q]();
  if (b.matches('img.px')) return b.classList.toggle('big');
  const box = b.closest('.code'); if (!box) return;
  const txt = box.querySelector('pre').textContent;
  if (b.dataset.c !== undefined) { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => b.textContent = '✓ Copiado').catch(() => b.textContent = 'No se pudo'); setTimeout(() => b.textContent = 'Copiar', 1500); }
  if (b.dataset.s !== undefined) { const [l, ...r] = txt.split('\n'); proj().files[l.match(/ruta:\s*(\S+)/)[1]] = r.join('\n'); save(); b.textContent = '✓ Guardado'; }
};

/* ---------- JSON ---------- */
function strip(s) { // quita comentarios // y /* */ fuera de cadenas (Bedrock los permite)
  let o = '', q = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { o += c; if (c === '\\') o += s[++i] || ''; else if (c === '"') q = 0; }
    else if (c === '"') { q = 1; o += c; }
    else if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; o += '\n'; }
    else if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i + 2); if (i < 0) break; i++; }
    else o += c;
  }
  return o;
}
function validar() {
  const txt = $('#inp').value.trim(), r = [];
  const chk = (n, s) => { try { JSON.parse(strip(s)); r.push('✅ ' + n); } catch (e) { r.push(`❌ ${n}: ${e.message}`); } };
  if (txt) { chk('texto pegado', txt); $('#inp').value = ''; }
  else { const p = proj(); Object.entries(p ? p.files : {}).filter(([k]) => k.endsWith('.json')).forEach(([k, v]) => chk(k, v)); }
  bot(r.length ? r.join('\n') : 'No hay JSON para validar. Pega uno en el cuadro de texto o crea un add-on primero.');
}

/* ---------- texturas (Canvas) ---------- */
const shade = (hex, d) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.max(0, Math.min(255, v + d))).join()})`; };
const GEN = {
  ruido: (c, col) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { c.fillStyle = shade(col, rnd(41) - 20); c.fillRect(x, y, 1, 1); } },
  mena: (c, col) => { GEN.ruido(c, '#7d7d7d'); for (let i = 0; i < 7; i++) { c.fillStyle = shade(col, rnd(30) - 15); c.fillRect(rnd(14), rnd(14), 2, 2); } },
  ladrillos: (c, col) => { c.fillStyle = shade(col, -50); c.fillRect(0, 0, 16, 16); for (let r = 0; r < 4; r++) for (let b = 0; b < 2; b++) { c.fillStyle = shade(col, rnd(21) - 10); const x = b * 8 + (r % 2 ? 4 : 0); c.fillRect(x, r * 4, Math.min(7, 16 - x), 3); if (x + 7 > 16) c.fillRect(0, r * 4, x + 7 - 16, 3); } },
  degradado: (c, col) => { for (let y = 0; y < 16; y++) { c.fillStyle = shade(col, 40 - y * 5); c.fillRect(0, y, 16, 1); } },
  clear: c => c.clearRect(0, 0, 16, 16)
};
const cv = $('#cv'), cx = cv.getContext('2d'); let tool = 'paint';
const dot = e => { const r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 16), y = Math.floor((e.clientY - r.top) / r.height * 16); if (tool === 'erase') cx.clearRect(x, y, 1, 1); else { cx.fillStyle = $('#col').value; cx.fillRect(x, y, 1, 1); } };
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); dot(e); cv.onpointermove = dot; };
cv.onpointerup = () => cv.onpointermove = null;
$('#tex').onclick = e => {
  const t = e.target.dataset;
  if (t.t) { tool = t.t; document.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === tool)); }
  if (t.g) { if (t.g !== 'clear') cx.clearRect(0, 0, 16, 16); GEN[t.g](cx, $('#col').value); }
};
$('#texSave').onclick = () => {
  const n = slug(prompt('Nombre de la textura:', 'mi_textura') || ''); if (!n) return;
  const src = cv.toDataURL('image/png'); ensure('Nuevo proyecto').files[`RP/textures/items/${n}.png`] = src; save();
  $('#tex').close(); add({ r: 'tex', t: `Textura guardada: RP/textures/items/${n}.png (toca para ampliar)`, src });
};

/* ---------- plantillas offline ---------- */
function newAddon() {
  const name = (prompt('Nombre del add-on:', 'Mi Add-on') || '').trim(); if (!name) return;
  const id = slug(name), ns = id.slice(0, 8), u = () => crypto.randomUUID(), [h1, m1, h2, m2] = [u(), u(), u(), u()];
  const p = ensure(name); p.name = name; const F = p.files, J = o => JSON.stringify(o, null, 2);
  const man = (type, h, m, dep) => J({ format_version: 2, header: { name: name + (dep ? ' BP' : ' RP'), description: 'Creado con AddonForge', uuid: h, version: [1, 0, 0], min_engine_version: [1, 20, 50] }, modules: [{ type, uuid: m, version: [1, 0, 0] }], ...(dep ? { dependencies: [{ uuid: dep, version: [1, 0, 0] }] } : {}) });
  F['BP/manifest.json'] = man('data', h1, m1, h2); F['RP/manifest.json'] = man('resources', h2, m2);
  F['BP/items/gema.json'] = J({ format_version: '1.20.50', 'minecraft:item': { description: { identifier: ns + ':gema', menu_category: { category: 'items' } }, components: { 'minecraft:icon': { texture: 'gema' }, 'minecraft:display_name': { value: 'Gema' }, 'minecraft:max_stack_size': 64 } } });
  F['BP/blocks/bloque.json'] = J({ format_version: '1.20.50', 'minecraft:block': { description: { identifier: ns + ':bloque', menu_category: { category: 'construction' } }, components: { 'minecraft:destructible_by_mining': { seconds_to_destroy: 2 } } } });
  F['RP/textures/item_texture.json'] = J({ resource_pack_name: id, texture_name: 'atlas.items', texture_data: { gema: { textures: 'textures/items/gema' } } });
  F['RP/textures/terrain_texture.json'] = J({ resource_pack_name: id, texture_name: 'atlas.terrain', padding: 8, num_mip_levels: 4, texture_data: { bloque: { textures: 'textures/blocks/bloque' } } });
  F['RP/blocks.json'] = J({ format_version: [1, 1, 0], [ns + ':bloque']: { sound: 'stone', textures: 'bloque' } });
  const t = document.createElement('canvas'); t.width = t.height = 16; const c = t.getContext('2d');
  GEN.mena(c, '#4fd1c5'); F['RP/textures/items/gema.png'] = t.toDataURL(); GEN.ruido(c, '#8a8a8a'); F['RP/textures/blocks/bloque.png'] = t.toDataURL();
  save(); drawProj();
  bot(`✅ Add-on **${name}** creado con UUIDs válidos:\n\`BP/manifest.json\`, \`RP/manifest.json\`, un ítem (${ns}:gema), un bloque (${ns}:bloque) y sus texturas 16x16.\nToca 📦 para exportar el .mcaddon.\n\`\`\`json\n${F['BP/manifest.json']}\n\`\`\``);
}
function newGeo() {
  const n = slug(prompt('Nombre del modelo:', 'robot') || ''); if (!n) return;
  const bone = (name, parent, pivot, origin, size, uv, mirror) => ({ name, ...(parent ? { parent } : {}), pivot, cubes: [{ origin, size, uv, ...(mirror ? { mirror: true } : {}) }] });
  const g = JSON.stringify({ format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.' + n, texture_width: 64, texture_height: 64, visible_bounds_width: 3, visible_bounds_height: 3, visible_bounds_offset: [0, 1, 0] }, bones: [
    bone('body', null, [0, 12, 0], [-4, 12, -2], [8, 12, 4], [16, 16]), bone('head', 'body', [0, 24, 0], [-4, 24, -4], [8, 8, 8], [0, 0]),
    bone('rightArm', 'body', [-5, 22, 0], [-8, 12, -2], [4, 12, 4], [40, 16]), bone('leftArm', 'body', [5, 22, 0], [4, 12, -2], [4, 12, 4], [40, 16], 1),
    bone('rightLeg', 'body', [-2, 12, 0], [-4, 0, -2], [4, 12, 4], [0, 16]), bone('leftLeg', 'body', [2, 12, 0], [0, 0, -2], [4, 12, 4], [0, 16], 1)] }] }, null, 2);
  ensure('Nuevo proyecto').files[`RP/models/entity/${n}.geo.json`] = g; save();
  bot(`🧊 Modelo guardado en \`RP/models/entity/${n}.geo.json\` (formato minecraft:geometry, 6 huesos). Edítalo o pídele cambios a la IA.\n\`\`\`json\n${g}\n\`\`\``);
}

/* ---------- exportar .mcaddon ---------- */
async function exportar() {
  const p = proj();
  if (!p || !Object.keys(p.files).length) return bot('Aún no hay archivos que exportar. Crea un add-on desde el menú +.');
  if (!window.JSZip) return bot('⚠️ Falta JSZip en www/lib. Ejecuta `npm install` (lo copia automáticamente).');
  const z = new JSZip(), s = slug(p.name);
  for (const [k, v] of Object.entries(p.files)) {
    const path = k.replace(/^(BP|RP)\//, `${s}_$1/`);
    v.startsWith('data:image/png;base64,') ? z.file(path, v.split(',')[1], { base64: true }) : z.file(path, v);
  }
  const file = s + '.mcaddon', C = window.Capacitor;
  try {
    if (C && C.isNativePlatform && C.isNativePlatform()) {
      const { Filesystem, Share } = C.Plugins;
      const r = await Filesystem.writeFile({ path: file, data: await z.generateAsync({ type: 'base64' }), directory: 'CACHE' });
      await Share.share({ title: file, url: r.uri, dialogTitle: 'Abrir con Minecraft' });
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(await z.generateAsync({ type: 'blob' })); a.download = file; a.click();
    }
    bot(`📦 \`${file}\` listo. Elige **Minecraft** en el menú de Android para importarlo.`);
  } catch (e) { bot('❌ No se pudo exportar: ' + e.message); }
}

/* ---------- chat / Gemini / offline ---------- */
async function gemini() {
  const hist = proj().chat.filter(m => m.r === 'u' || m.r === 'b').slice(-12).map(m => ({ role: m.r === 'u' ? 'user' : 'model', parts: [{ text: m.t }] }));
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': LS.af_k }, body: JSON.stringify({ systemInstruction: { parts: [{ text: SYS }] }, contents: hist }) });
  const j = await res.json(); if (!res.ok) throw new Error(j.error ? j.error.message : res.status);
  return ((j.candidates || [])[0]?.content?.parts || []).map(x => x.text || '').join('') || '(sin respuesta)';
}
async function send() {
  const t = $('#inp').value.trim(); if (!t) return;
  $('#inp').value = ''; add({ r: 'u', t });
  if (LS.af_k) { try { bot(await gemini()); } catch (e) { bot('⚠️ No pude contactar a Gemini (' + e.message + ').' + (/not found|404|no longer|deprecat/i.test(e.message) ? ' Abre Configuración y toca «Actualizar lista de modelos».' : ' Puedes seguir con las plantillas del menú +.')); } return; }
  const l = t.toLowerCase();
  if (/valid|json/.test(l)) { $('#inp').value = /^[\[{]/.test(t) ? t : ''; validar(); }
  else if (/textura|pixel/.test(l)) $('#tex').showModal();
  else if (/modelo|geo/.test(l)) newGeo();
  else if (/add-?on|manifest|nuevo|crear/.test(l)) newAddon();
  else bot('Sin API Key trabajo con plantillas locales. Toca **+** para crear un add-on, validar JSON, dibujar una textura o generar un modelo. Para chatear con IA, agrega tu clave en Configuración.');
}
const ACT = { addon: newAddon, json: validar, tex: () => $('#tex').showModal(), geo: newGeo };
$('#menu').onclick = e => { const b = e.target.closest('[data-a]'); if (b) { $('#menu').hidden = true; ACT[b.dataset.a](); } };
$('#plus').onclick = () => $('#menu').hidden = !$('#menu').hidden;
$('#send').onclick = send;
$('#inp').oninput = e => { e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; };
$('#exp').onclick = exportar;

/* ---------- voz ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
$('#mic').onclick = () => {
  if (!SR) return bot('🎤 El dictado de esta app no está disponible en tu WebView. Usa el micrófono del teclado de Android.');
  const r = new SR(); r.lang = 'es-ES'; r.onresult = e => $('#inp').value += e.results[0][0].transcript; r.onerror = () => bot('🎤 No pude escuchar. Revisa el permiso de micrófono.'); r.start();
};

/* ---------- drawer y configuración ---------- */
const paint = () => $('#modelName').textContent = model();
const fill = () => { const cur = LS.af_m; $('#model').innerHTML = [...new Set([...models(), cur])].map(m => `<option${m === cur ? ' selected' : ''}>${m}</option>`).join(''); };
const closeDrawer = () => document.body.classList.remove('open');
$('#menuBtn').onclick = () => document.body.classList.add('open');
$('#ov').onclick = closeDrawer;
$('#newchat').onclick = () => { cur = null; drawProj(); show(); closeDrawer(); };
$('#cfg').onclick = () => { $('#key').value = LS.af_k || ''; $('#manual').value = LS.af_mm || ''; $('#setMsg').textContent = ''; fill(); closeDrawer(); $('#set').showModal(); };
$('#modelPill').onclick = $('#cfg').onclick;
$('#refresh').onclick = async () => {
  const k = $('#key').value.trim() || LS.af_k, msg = $('#setMsg');
  if (!k) return msg.textContent = 'Pega tu API Key para consultar los modelos disponibles.';
  msg.textContent = 'Consultando…';
  try {
    const out = []; let tok = '';
    do {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000' + (tok ? '&pageToken=' + encodeURIComponent(tok) : ''), { headers: { 'x-goog-api-key': k } });
      const j = await r.json(); if (!r.ok) throw new Error(j.error ? j.error.message : r.status);
      out.push(...(j.models || [])); tok = j.nextPageToken || '';
    } while (tok);
    const l = out.filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace('models/', ''))
      .filter(n => /^gemini/.test(n) && !/embedding|tts|image|live|audio|robotics|computer-use|2\.5/.test(n));
    if (!l.length) throw new Error('la API no devolvió modelos compatibles');
    l.sort((a, b) => (b === DEF) - (a === DEF) || a.localeCompare(b));
    LS.af_l = JSON.stringify(l); if (!l.includes(LS.af_m)) LS.af_m = l[0];
    fill(); msg.textContent = l.length + ' modelos disponibles.';
  } catch (e) { msg.textContent = 'No se pudo actualizar: ' + e.message; }
};
$('#setSave').onclick = () => {
  const k = $('#key').value.trim(), mm = $('#manual').value.trim();
  k ? LS.af_k = k : LS.removeItem('af_k'); LS.af_m = $('#model').value || DEF; mm ? LS.af_mm = mm : LS.removeItem('af_mm');
  paint(); $('#set').close();
};
drawProj(); show(); paint();
