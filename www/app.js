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
const save = () => { try { LS.af_p = JSON.stringify(P); } catch (e) { console.warn('almacenamiento lleno', e); } };
function setFile(path, content) { // guarda copia previa para poder deshacer
  const p = ensure('Nuevo proyecto'); p.hist = p.hist || [];
  p.hist.push({ k: path, v: path in p.files ? p.files[path] : null }); if (p.hist.length > 10) p.hist.shift();
  p.files[path] = content; save();
}
function undo(path) {
  const p = proj(); if (!p || !p.hist) return null; let i = p.hist.length - 1;
  if (path) while (i >= 0 && p.hist[i].k !== path) i--;
  if (i < 0) return null; const [h] = p.hist.splice(i, 1);
  h.v === null ? delete p.files[h.k] : p.files[h.k] = h.v; save(); return h.k;
}
function undoLast() { const p = proj(), h = p && p.hist && p.hist[p.hist.length - 1]; if (!h) return bot('No hay cambios para deshacer.'); bot('Cambio revertido en `' + undo(h.k) + '`.'); }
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
  d.innerHTML = m.r === 'geo' ? `<p>${esc(m.t)} (arrastra para rotar)</p><canvas class="v3d" width="320" height="230"></canvas>` : m.r === 'tex' ? `<p>${esc(m.t)}</p><img class="px" src="${m.src}" alt="textura">` : m.r === 'u' ? `<p>${esc(m.t).replace(/\n/g, '<br>')}</p>` : fmt(m.t);
  if (m.r === 'geo') viewer(d.querySelector('canvas'), m.path);
  return d;
}
function show() {
  const c = $('#chat'), p = proj(); c.innerHTML = '';
  if (!p || !p.chat.length) c.innerHTML = `<div class="hero"><div class="logo">${ICO('spark')}</div><h1>¿Qué add-on creamos hoy?</h1><div class="chips"><button data-q="addon">${ICO('spark')}Nuevo add-on</button><button data-q="tex">${ICO('grid')}Textura 16x16</button><button data-q="geo">${ICO('cube')}Modelo 3D</button></div></div>`;
  else p.chat.slice(-20).forEach(m => c.append(el(m)));
  c.scrollTop = c.scrollHeight;
}
function add(m) {
  const p = ensure(m.r === 'u' ? m.t.slice(0, 24) : undefined); p.chat.push(m); if (p.chat.length > 200) p.chat.splice(0, p.chat.length - 200); save();
  const c = $('#chat'); if (p.chat.length === 1) c.innerHTML = ''; c.append(el(m));
  for (const o of [...c.querySelectorAll('.msg:not(.typing)')].slice(0, -20)) o.remove();
  c.scrollTop = c.scrollHeight;
}
function typing() { const d = document.createElement('div'); d.className = 'msg b typing'; d.innerHTML = '<i></i><i></i><i></i>'; const c = $('#chat'); c.append(d); c.scrollTop = c.scrollHeight; return d; }
const bot = t => add({ r: 'b', t });
$('#chat').onclick = e => {
  const b = e.target, q = b.closest('[data-q]');
  if (q) return ACT[q.dataset.q]();
  if (b.matches('img.px')) return b.classList.toggle('big');
  const box = b.closest('.code'); if (!box) return;
  const txt = box.querySelector('pre').textContent;
  if (b.dataset.c !== undefined) { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => b.textContent = '✓ Copiado').catch(() => b.textContent = 'No se pudo'); setTimeout(() => b.textContent = 'Copiar', 1500); }
  if (b.dataset.s !== undefined) {
    const [l, ...r] = txt.split('\n'), path = l.match(/ruta:\s*(\S+)/)[1];
    if (b.dataset.s === 'u') { undo(path); b.dataset.s = ''; b.textContent = 'Guardar'; return; }
    setFile(path, r.join('\n')); b.dataset.s = 'u'; b.textContent = 'Deshacer';
    if (/\.geo\.json$/.test(path)) add({ r: 'geo', t: 'Vista previa de ' + path, path });
  }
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
  const src = cv.toDataURL('image/png'); setFile(`RP/textures/items/${n}.png`, src);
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
  const gp = `RP/models/entity/${n}.geo.json`; setFile(gp, g);
  bot(`🧊 Modelo guardado en \`RP/models/entity/${n}.geo.json\` (formato minecraft:geometry, 6 huesos).\n\`\`\`json\n${g}\n\`\`\``);
  add({ r: 'geo', t: 'Vista previa 3D', path: gp });
}

/* ---------- visor 3D (wireframe) ---------- */
const VCOL = ['#4285F4', '#9B72CB', '#5ac8a8', '#f2b880', '#ef7b8f', '#8ab4f8'];
function viewer(cv, path) {
  let g; try { g = JSON.parse(strip(proj().files[path]))['minecraft:geometry'][0]; } catch (e) { return; }
  const cubes = []; (g.bones || []).forEach((b, i) => (b.cubes || []).forEach(c => cubes.push({ o: c.origin, s: c.size, c: VCOL[i % 6] })));
  if (!cubes.length) return;
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, ymax = Math.max(1, ...cubes.map(c => c.o[1] + c.s[1]));
  const ext = Math.max(ymax, 2 * Math.max(...cubes.flatMap(c => [Math.abs(c.o[0]), Math.abs(c.o[0] + c.s[0]), Math.abs(c.o[2]), Math.abs(c.o[2] + c.s[2])])));
  const sc = Math.min(W, H) / (ext * 1.15), V = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]], E = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  let yaw = .6, pit = .3, d = null;
  const draw = () => {
    ctx.clearRect(0, 0, W, H); const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit);
    for (const c of cubes) {
      const P = V.map(v => { const x = c.o[0] + v[0] * c.s[0], y = c.o[1] + v[1] * c.s[1] - ymax / 2, z = c.o[2] + v[2] * c.s[2], Z = -x * sy + z * cy; return [W / 2 + (x * cy + z * sy) * sc, H / 2 - (y * cp + Z * sp) * sc]; });
      ctx.strokeStyle = c.c; ctx.lineWidth = 1.5; ctx.beginPath(); E.forEach(([a, b]) => { ctx.moveTo(P[a][0], P[a][1]); ctx.lineTo(P[b][0], P[b][1]); }); ctx.stroke();
    }
  };
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); d = [e.clientX, e.clientY]; };
  cv.onpointermove = e => { if (!d) return; yaw += (e.clientX - d[0]) * .012; pit = Math.max(-1.4, Math.min(1.4, pit + (e.clientY - d[1]) * .012)); d = [e.clientX, e.clientY]; draw(); };
  cv.onpointerup = () => d = null; draw();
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
      const o = window.AndroidBridge ? String(window.AndroidBridge.abrirArchivo(r.uri.replace(/^file:\/\//, ''))) : '';
      if (o !== 'ok') await Share.share({ title: file, url: r.uri, dialogTitle: 'Abrir con Minecraft' });
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(await z.generateAsync({ type: 'blob' })); a.download = file; a.click();
    }
    bot(`📦 \`${file}\` listo. Elige **Minecraft** en el menú de Android para importarlo.`);
  } catch (e) { bot('❌ No se pudo exportar: ' + e.message); }
}

/* ---------- chat / Gemini / offline ---------- */
const TOOLS = [{ functionDeclarations: [{ name: 'crear_alarma', description: 'Crea una alarma real en el reloj de Android del usuario.', parameters: { type: 'object', properties: { hora: { type: 'integer', description: 'Hora en formato 24 h (0-23)' }, minuto: { type: 'integer', description: 'Minuto (0-59)' }, etiqueta: { type: 'string', description: 'Texto de la alarma' } }, required: ['hora', 'minuto'] } }] }];
const ahora = () => { const d = new Date(); return d.toLocaleString('es-ES', { dateStyle: 'full', timeStyle: 'medium' }) + ' (zona ' + Intl.DateTimeFormat().resolvedOptions().timeZone + ')'; };
function crearAlarma(h, m, msg) {
  h = Math.trunc(h); m = Math.trunc(m);
  if (!(h >= 0 && h < 24 && m >= 0 && m < 60)) return 'Hora inválida.';
  if (!window.AndroidBridge) return 'Las alarmas solo funcionan en la app instalada en Android.';
  const r = String(window.AndroidBridge.crearAlarma(h, m, msg || 'AddonForge'));
  return r === 'ok' ? `Alarma creada para las ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}.` : 'No se pudo crear la alarma: ' + r;
}
function parseAlarma(t) {
  const l = t.toLowerCase(); if (/\ben\s+\d+\s*(min|hora)/.test(l)) return null;
  const m = l.match(/alarma.*?\b(\d{1,2})(?:[:.h]\s*(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?|de la mañana|de la tarde|de la noche)?/); if (!m) return null;
  let h = +m[1], mi = +(m[2] || 0); const s = m[3] || ''; if (/y media/.test(l)) mi = 30;
  if (/p\.?\s?m|tarde|noche/.test(s) && h < 12) h += 12; if (/a\.?\s?m|mañana/.test(s) && h === 12) h = 0;
  if (h > 23 || mi > 59) return null; const e = t.match(/\bpara\s+(.+)$/i);
  return { h, m: mi, msg: e ? e[1].slice(0, 60) : 'AddonForge' };
}
async function gemini() {
  const contents = proj().chat.filter(m => m.r === 'u' || m.r === 'b').slice(-12).map(m => ({ role: m.r === 'u' ? 'user' : 'model', parts: [{ text: m.t }] }));
  while (contents.length && contents[0].role === 'model') contents.shift();
  for (let paso = 0; paso < 4; paso++) {
    const sys = SYS + '\nFecha y hora actual del dispositivo del usuario: ' + ahora() + '. Si pide una alarma, usa la herramienta crear_alarma.';
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': LS.af_k }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, tools: TOOLS }) });
    const j = await res.json(); if (!res.ok) throw new Error(j.error ? j.error.message : res.status);
    const parts = ((j.candidates || [])[0] || {}).content ? j.candidates[0].content.parts || [] : [], calls = parts.filter(x => x.functionCall);
    if (!calls.length) return parts.map(x => x.text || '').join('') || '(sin respuesta)';
    contents.push({ role: 'model', parts });
    contents.push({ role: 'user', parts: calls.map(x => { const a = x.functionCall.args || {}; return { functionResponse: { name: x.functionCall.name, response: { resultado: x.functionCall.name === 'crear_alarma' ? crearAlarma(+a.hora, +a.minuto, a.etiqueta) : 'herramienta desconocida' } } }; }) });
  }
  return '(La IA hizo demasiados pasos seguidos; intenta de nuevo.)';
}
async function send() {
  const t = $('#inp').value.trim(); if (!t) return;
  $('#inp').value = ''; $('#inp').style.height = 'auto'; add({ r: 'u', t });
  const l = t.toLowerCase();
  if (LS.af_k) {
    const tp = typing();
    try { const r = await gemini(); tp.remove(); bot(r); }
    catch (e) { tp.remove(); bot('⚠️ No pude contactar a Gemini (' + e.message + ').' + (/not found|404|no longer|deprecat/i.test(e.message) ? ' Abre Configuración y toca «Actualizar lista de modelos».' : ' Puedes seguir con las plantillas del menú +.')); }
    return;
  }
  if (/alarma/.test(l)) { const a = parseAlarma(t); return bot(a ? crearAlarma(a.h, a.m, a.msg) : 'No entendí la hora. Prueba: «pon una alarma a las 7:30».'); }
  if (/qu[eé] hora|hora es|qu[eé] d[ií]a|qu[eé] fecha|fecha de hoy/.test(l)) return bot('Son las ' + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) + ' del ' + new Date().toLocaleDateString('es-ES', { dateStyle: 'full' }) + '.');
  if (/valid|json/.test(l)) { $('#inp').value = /^[\[{]/.test(t) ? t : ''; validar(); }
  else if (/textura|pixel/.test(l)) $('#tex').showModal();
  else if (/modelo|geo/.test(l)) newGeo();
  else if (/add-?on|manifest|nuevo|crear/.test(l)) newAddon();
  else bot('Sin API Key trabajo con plantillas locales. Toca **+** para crear un add-on, validar JSON, dibujar una textura o generar un modelo. Para chatear con IA, agrega tu clave en Configuración.');
}
const ACT = { addon: newAddon, json: validar, tex: () => $('#tex').showModal(), geo: newGeo, undo: undoLast };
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
$('#ver').textContent = window.AF_VERSION || '';
drawProj(); show(); paint();
