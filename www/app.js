'use strict';
const $ = s => document.querySelector(s), LS = localStorage;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'addon';
const rnd = n => Math.floor(Math.random() * n);
const SYS = 'Eres Creasalu IA, experta en add-ons de Minecraft Bedrock (manifest, items, bloques, entidades, recetas, scripts, animaciones, .geo.json, texturas). Responde en español, breve. Cuando muestres un archivo en un bloque de código, usa como PRIMERA línea "// ruta: BP/items/ejemplo.json" (BP = behavior pack, RP = resource pack). SÍ tienes acceso real a la tablet con buscar_carpeta, leer_archivo_real y guardar_archivo_real: úsalas en lugar de pedir que copien y peguen, y nunca digas que no puedes acceder a sus carpetas. Antes de modificar un archivo, léelo.';
let P = [], cur = null; try { P = JSON.parse(LS.af_p || '[]'); } catch (e) { P = []; }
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
  if (h.real) { const r = storage('restaurarBackup', h.k, !!h.nuevo); if (r.error) bot('⚠️ ' + r.error); }
  else { h.v === null ? delete p.files[h.k] : p.files[h.k] = h.v; }
  save(); return h.k;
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
  d.innerHTML = m.r === 'geo' ? `<p>${esc(m.t)} (arrastra para rotar)</p><canvas class="v3d" width="320" height="230"></canvas>` : m.r === 'tex' ? `<p>${esc(m.t)}</p><img class="px" src="${m.src}" ${m.path ? `data-p="${esc(m.path)}"` : ''} alt="textura">` : m.r === 'u' ? `<p>${esc(m.t).replace(/\n/g, '<br>')}</p>` : fmt(m.t);
  if (m.r === 'geo') viewer(d.querySelector('canvas'), m.path);
  return d;
}
function show() {
  const c = $('#chat'), p = proj(); c.innerHTML = '';
  if (!p || !p.chat.length) c.innerHTML = `<div class="hero"><div class="logo">${ICO('spark')}</div><h1>¡Hola! Soy Creasalu IA.<br>¿Qué creamos hoy?</h1><div class="chips"><button data-q="addon">${ICO('spark')}Nuevo add-on</button><button data-q="tex">${ICO('grid')}Textura 16x16</button><button data-q="geo">${ICO('cube')}Modelo 3D</button></div></div>`;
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
  if (b.matches('img.px')) return b.dataset.p ? openTex(b.dataset.p) : b.classList.toggle('big');
  const box = b.closest('.code'); if (!box) return;
  const txt = box.querySelector('pre').textContent;
  if (b.dataset.c !== undefined) { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => b.textContent = '✓ Copiado').catch(() => b.textContent = 'No se pudo'); setTimeout(() => b.textContent = 'Copiar', 1500); }
  if (b.dataset.s !== undefined) {
    const [l, ...r] = txt.split('\n'), path = l.match(/ruta:\s*(\S+)/)[1];
    if (b.dataset.s === 'u') { undo(path); b.dataset.s = ''; b.textContent = 'Guardar'; return; }
    const v = prep(path, r.join('\n')); if (!v.ok) return bot('⚠️ No guardé `' + path + '`: ' + v.error + ' Pídele a la IA que lo corrija.');
    setFile(path, v.content); b.dataset.s = 'u'; b.textContent = 'Deshacer';
    if (v.note) bot('ℹ️ `' + path + '`: ' + v.note);
    if (/\.geo\.json$/i.test(path)) add({ r: 'geo', t: 'Vista previa de ' + path, path });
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
const cv = $('#cv'), cx = cv.getContext('2d'); let tool = 'paint', editPath = null; cx.imageSmoothingEnabled = false;
function openTex(path) {
  editPath = path || null; cx.clearRect(0, 0, 16, 16);
  const src = path && proj() && proj().files[path];
  if (src) { const im = new Image(); im.onload = () => { cx.drawImage(im, 0, 0, 16, 16); im.onload = null; }; im.src = src; }
  $('#tex').showModal();
}
const dot = e => { const r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 16), y = Math.floor((e.clientY - r.top) / r.height * 16); if (tool === 'erase') cx.clearRect(x, y, 1, 1); else { cx.fillStyle = $('#col').value; cx.fillRect(x, y, 1, 1); } };
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); dot(e); cv.onpointermove = dot; };
cv.onpointerup = () => cv.onpointermove = null;
$('#tex').onclick = e => {
  const t = e.target.dataset;
  if (t.t) { tool = t.t; document.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === tool)); }
  if (t.g) { if (t.g !== 'clear') cx.clearRect(0, 0, 16, 16); GEN[t.g](cx, $('#col').value); }
};
$('#texSave').onclick = () => {
  const path = editPath || (() => { const n = slug(prompt('Nombre de la textura:', 'mi_textura') || ''); return n ? `RP/textures/items/${n}.png` : null; })();
  if (!path) return;
  const src = cv.toDataURL('image/png'); setFile(path, src); editPath = null;
  $('#tex').close(); add({ r: 'tex', t: `Textura guardada: ${path} (toca la imagen para editarla)`, src, path });
};

/* ---------- plantillas offline ---------- */
function newAddon() {
  const name = (prompt('Nombre del add-on:', 'Mi Add-on') || '').trim(); if (!name) return;
  const id = slug(name), ns = id.slice(0, 8), u = () => crypto.randomUUID(), [h1, m1, h2, m2] = [u(), u(), u(), u()];
  const p = ensure(name); p.name = name; const F = p.files, J = o => JSON.stringify(o, null, 2);
  const man = (type, h, m, dep) => J({ format_version: 2, header: { name: name + (dep ? ' BP' : ' RP'), description: 'Creado con Creasalu IA', uuid: h, version: [1, 0, 0], min_engine_version: [1, 20, 50] }, modules: [{ type, uuid: m, version: [1, 0, 0] }], ...(dep ? { dependencies: [{ uuid: dep, version: [1, 0, 0] }] } : {}) });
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
  let g; try { g = JSON.parse(strip(proj().files[path] ?? (proj().prev || {})[path]))['minecraft:geometry'][0]; } catch (e) { return; }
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
const S = d => ({ type: 'string', description: d }), I = d => ({ type: 'integer', description: d });
const FN = (name, description, properties, required) => ({ name, description, parameters: { type: 'object', properties, required } });
const TOOLS = [{ functionDeclarations: [
  FN('crear_alarma', 'Crea una alarma real en el reloj de Android del usuario.', { hora: I('Hora 24 h (0-23)'), minuto: I('Minuto (0-59)'), etiqueta: S('Texto de la alarma') }, ['hora', 'minuto']),
  FN('buscar_carpeta', 'Busca carpetas por nombre en la tablet (Download, Documents, carpetas de Minecraft y almacenamiento interno, hasta 3 niveles). Devuelve la ruta y los archivos de cada coincidencia.', { nombre: S('Nombre o parte del nombre, ej. "portal gun 1.3"') }, ['nombre']),
  FN('leer_archivo_real', 'Lee un archivo (.json, .geo.json, .js, .ts, .lang, .mcfunction, .txt, .md) de la tablet por su ruta completa.', { ruta: S('Ruta completa, ej. /storage/emulated/0/Download/portal gun 1.3/manifest.json') }, ['ruta']),
  FN('guardar_archivo_real', 'Guarda un archivo en la tablet (hace copia .bak y valida el JSON). Envía el contenido COMPLETO.', { ruta: S('Ruta completa del archivo'), contenido: S('Contenido completo nuevo') }, ['ruta', 'contenido']),
  FN('leer_archivo_proyecto', 'Lee un archivo del proyecto actual de la app (por ejemplo, de una carpeta importada).', { ruta: S('Ruta relativa dentro del proyecto') }, ['ruta']),
  FN('guardar_archivo_proyecto', 'Guarda un archivo en el proyecto actual (se valida el JSON y se incluye al exportar el .mcaddon). Rutas como BP/manifest.json o RP/models/entity/robot.geo.json.', { ruta: S('Ruta relativa, empieza con BP/ o RP/'), contenido: S('Contenido completo') }, ['ruta', 'contenido']),
  FN('crear_textura', 'Dibuja una textura pixel-art 16x16 y la guarda en RP/textures/items/<nombre>.png.', { nombre: S('Nombre sin espacios'), paleta: { type: 'array', description: 'Colores usados', items: { type: 'object', properties: { c: S('Un solo carácter, símbolo del color'), hex: S('Color #RRGGBB') }, required: ['c', 'hex'] } }, filas: { type: 'array', description: 'EXACTAMENTE 16 filas de 16 caracteres; "." = transparente', items: { type: 'string' } } }, ['nombre', 'paleta', 'filas']),
  FN('generar_uuid', 'Devuelve un UUID v4 válido para manifest.json.', { }, [])
] }];
const ahora = () => { const d = new Date(); return d.toLocaleString('es-ES', { dateStyle: 'full', timeStyle: 'medium' }) + ' (zona ' + Intl.DateTimeFormat().resolvedOptions().timeZone + ')'; };
function crearAlarma(h, m, msg) {
  h = Math.trunc(h); m = Math.trunc(m);
  if (!(h >= 0 && h < 24 && m >= 0 && m < 60)) return 'Hora inválida.';
  if (!window.AndroidBridge) return 'Las alarmas solo funcionan en la app instalada en Android.';
  const r = String(window.AndroidBridge.crearAlarma(h, m, msg || 'Creasalu IA'));
  return r === 'ok' ? `Alarma creada para las ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}.` : 'No se pudo crear la alarma: ' + r;
}
function parseAlarma(t) {
  const l = t.toLowerCase(); if (/\ben\s+\d+\s*(min|hora)/.test(l)) return null;
  const m = l.match(/alarma.*?\b(\d{1,2})(?:[:.h]\s*(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?|de la mañana|de la tarde|de la noche)?/); if (!m) return null;
  let h = +m[1], mi = +(m[2] || 0); const s = m[3] || ''; if (/y media/.test(l)) mi = 30;
  if (/p\.?\s?m|tarde|noche/.test(s) && h < 12) h += 12; if (/a\.?\s?m|mañana/.test(s) && h === 12) h = 0;
  if (h > 23 || mi > 59) return null; const e = t.match(/\bpara\s+(.+)$/i);
  return { h, m: mi, msg: e ? e[1].slice(0, 60) : 'Creasalu IA' };
}

/* ---------- almacenamiento real (AndroidStorage) + validación ---------- */
function storage(fn, ...args) {
  if (!window.AndroidStorage) return { error: 'El acceso a carpetas solo funciona en la app instalada en Android.' };
  try { return JSON.parse(window.AndroidStorage[fn](...args)); } catch (e) { return { error: String(e.message || e) }; }
}
function prep(path, text) { // valida (y si puede, corrige) JSON antes de guardar
  if (!/\.json$/i.test(path)) return { ok: true, content: text };
  let obj, content = text, note = '';
  try { obj = JSON.parse(strip(text)); }
  catch (e) {
    try { obj = JSON.parse(strip(text).replace(/[“”]/g, '"').replace(/,(\s*[}\]])/g, '$1')); content = JSON.stringify(obj, null, 2); note = 'Corregí automáticamente comas finales o comillas inválidas.'; }
    catch (e2) { return { ok: false, error: 'JSON inválido (' + e.message + ').' }; }
  }
  if (/\.geo\.json$/i.test(path)) {
    const g = obj && obj['minecraft:geometry'];
    if (!obj || typeof obj.format_version !== 'string') return { ok: false, error: 'Falta "format_version" (texto, ej. "1.12.0").' };
    if (!Array.isArray(g) || !g.length) return { ok: false, error: 'Falta el arreglo "minecraft:geometry".' };
    for (const x of g) {
      if (!x.description || typeof x.description.identifier !== 'string') return { ok: false, error: 'Cada geometría necesita description.identifier.' };
      if (x.bones !== undefined && !Array.isArray(x.bones)) return { ok: false, error: '"bones" debe ser un arreglo.' };
    }
  }
  if (/\.animation\.json$/i.test(path) && (!obj || typeof obj.format_version !== 'string' || typeof obj.animations !== 'object')) return { ok: false, error: 'Una animación necesita "format_version" (texto) y el objeto "animations".' };
  return { ok: true, content, note };
}
const okPath = r => /^[\w\-. ]+(\/[\w\-. ]+)*$/.test(r) && !r.includes('..');
function guardarReal(ruta, texto) {
  const v = prep(ruta, texto); if (!v.ok) return { error: v.error + ' No se guardó nada; corrige el archivo y vuelve a llamar.' };
  const r = storage('guardarArchivoReal', ruta, v.content);
  if (r.ok) {
    const p = ensure('Nuevo proyecto'); p.hist = p.hist || []; p.hist.push({ k: ruta, v: null, real: true, nuevo: !!r.nuevo }); if (p.hist.length > 10) p.hist.shift(); save();
    if (v.note) r.aviso = v.note;
    if (/\.geo\.json$/i.test(ruta)) { p.prev = p.prev || {}; p.prev[ruta] = v.content; add({ r: 'geo', t: 'Vista previa de ' + ruta, path: ruta }); }
    else bot('Guardé `' + ruta + '`' + (r.nuevo ? ' (archivo nuevo)' : ' y dejé una copia `.bak`') + '. «Deshacer último cambio» en el menú + lo revierte.' + (v.note ? '\n' + v.note : ''));
  }
  return r;
}
function crearTextura(a) {
  const pal = {}; (a.paleta || []).forEach(x => { if (x && x.c && /^#?[0-9a-f]{6}$/i.test(x.hex || '')) pal[String(x.c)[0]] = '#' + x.hex.replace('#', ''); });
  const f = a.filas || []; if (f.length !== 16 || f.some(r => String(r).length !== 16)) return { error: 'Se necesitan EXACTAMENTE 16 filas de 16 caracteres.' };
  const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d');
  f.forEach((row, y) => [...row].forEach((ch, i) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(i, y, 1, 1); } }));
  const ruta = `RP/textures/items/${slug(a.nombre || 'textura')}.png`, src = c.toDataURL('image/png'); c.width = c.height = 0;
  setFile(ruta, src); add({ r: 'tex', t: `Textura creada: ${ruta} (toca la imagen para retocarla)`, src, path: ruta }); return { ok: true, ruta };
}
function runTool(n, a) {
  if (n === 'crear_alarma') return crearAlarma(+a.hora, +a.minuto, a.etiqueta);
  if (n === 'buscar_carpeta') return storage('buscarCarpeta', String(a.nombre || ''));
  if (n === 'leer_archivo_real') return storage('leerArchivoReal', String(a.ruta || ''));
  if (n === 'guardar_archivo_real') return guardarReal(String(a.ruta || ''), String(a.contenido || ''));
  if (n === 'leer_archivo_proyecto') { const p = proj(), v = p && p.files[a.ruta]; return v === undefined ? { error: 'Ese archivo no existe en el proyecto.' } : { contenido: v.startsWith('data:') ? '(imagen)' : v.slice(0, 100000) }; }
  if (n === 'guardar_archivo_proyecto') {
    const r = String(a.ruta || ''); if (!okPath(r)) return { error: 'Ruta no válida (usa BP/... o RP/... sin "..").' };
    const v = prep(r, String(a.contenido || '')); if (!v.ok) return { error: v.error + ' No se guardó; corrige y reintenta.' };
    setFile(r, v.content); if (/\.geo\.json$/i.test(r)) add({ r: 'geo', t: 'Vista previa de ' + r, path: r }); return { ok: true, aviso: v.note || undefined };
  }
  if (n === 'crear_textura') return crearTextura(a);
  if (n === 'generar_uuid') return { uuid: crypto.randomUUID() };
  return { error: 'herramienta desconocida' };
}
function fmtBusqueda(r) {
  if (r.error) return '⚠️ ' + r.error;
  if (!(r.resultados || []).length) return r.aviso || 'No encontré esa carpeta.';
  return r.resultados.map(c => '`' + c.ruta + '`\n' + c.archivos.slice(0, 25).map(a => '• ' + a).join('\n') + (c.archivos.length > 25 ? `\n… y ${c.archivos.length - 25} más` : '')).join('\n\n');
}

/* ---------- importar carpeta/archivos (respaldo) ---------- */
function importFiles(nombre, files) {
  const n = Object.keys(files).length;
  if (!n) return bot('No encontré archivos compatibles (.json, .js, .lang, .mcfunction, .txt, .png).');
  cur = null; const p = ensure(nombre); Object.assign(p.files, files); save(); drawProj();
  bot(`Importé **${n}** archivos de «${nombre}». Ya puedo leerlos y editarlos; pídeme lo que necesites.`);
}
window.__importado = (nombre, files) => importFiles(nombre, files);
function importar() { if (window.AndroidStorage && window.AndroidStorage.elegirCarpeta) window.AndroidStorage.elegirCarpeta(); else $('#fin').click(); }
$('#fin').onchange = async e => {
  const out = {}; let total = 0, nombre = 'Importado';
  for (const f of [...e.target.files]) {
    const rel = f.webkitRelativePath || f.name; if (f.webkitRelativePath) nombre = rel.split('/')[0];
    if (total > 2.5e6) break;
    if (/\.(json|js|ts|lang|mcfunction|txt|md)$/i.test(f.name) && f.size < 3e5) { out[rel] = await f.text(); total += f.size; }
    else if (/\.png$/i.test(f.name) && f.size < 1.5e5) { out[rel] = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); }); total += f.size; }
  }
  e.target.value = ''; importFiles(nombre, out);
};

/* ---------- video de referencia (5 fotogramas, sin Base64 del video) ---------- */
let frames = null;
function paintAtt() {
  const a = $('#att'); a.hidden = !frames; $('#thumbs').innerHTML = frames ? frames.map(f => `<img src="${f}" alt="">`).join('') : '';
}
const takeFrames = () => { const f = frames; frames = null; paintAtt(); return f; };
async function extraerFrames(file) {
  const url = URL.createObjectURL(file), v = document.createElement('video'); let c = null;
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  try {
    v.src = url;
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('No pude leer ese video.')); setTimeout(() => no(new Error('El video tardó demasiado en cargar.')), 15000); });
    const dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 0.1, vw = v.videoWidth || 512, vh = v.videoHeight || 288;
    c = document.createElement('canvas'); c.width = Math.min(512, vw); c.height = Math.max(1, Math.round(c.width * vh / vw));
    const x = c.getContext('2d'), out = [];
    for (let i = 0; i < 5; i++) {
      await new Promise(r => { const to = setTimeout(r, 4000); v.onseeked = () => { clearTimeout(to); r(); }; v.currentTime = dur * (i + .5) / 5; });
      x.drawImage(v, 0, 0, c.width, c.height); out.push(c.toDataURL('image/jpeg', .7));
    }
    return out;
  } finally {
    v.onloadeddata = v.onerror = v.onseeked = null; v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url);
    if (c) c.width = c.height = 0;
  }
}
$('#vin').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  $('#att').hidden = false; $('#thumbs').textContent = 'Procesando video…';
  try { frames = await extraerFrames(f); } catch (x) { frames = null; bot('⚠️ ' + x.message); }
  paintAtt();
};
$('#attX').onclick = () => { frames = null; paintAtt(); };

/* ---------- Gemini + chat ---------- */
const PREG = { geo: '¿Qué modelo 3D quieres? Descríbelo (forma, partes, estilo).', tex: '¿Qué textura 16x16 quieres? Descríbela.', addon: '¿Qué add-on quieres crear? Cuéntame qué hace.' };
const EXTRA = {
  geo: 'TAREA: diseña un modelo .geo.json de Minecraft Bedrock COMPLEJO y detallado según lo que pida el usuario: format_version "1.12.0", "minecraft:geometry" con description (identifier "geometry.nombre", texture_width/height, visible_bounds), MUCHOS huesos con jerarquía parent y pivotes correctos, cubos con origin/size/uv exactos y proporciones realistas (un humanoide mide unos 32 px de alto), con detalles propios del diseño (articulaciones, cabina, armadura, antenas, etc.). Guárdalo con guardar_archivo_proyecto en RP/models/entity/<nombre>.geo.json y, si el usuario lo pide o se ve útil, también una animación en RP/animations/<nombre>.animation.json. Responde solo con un resumen breve.',
  tex: 'TAREA: diseña una textura pixel-art 16x16 según lo que pida el usuario usando la herramienta crear_textura: paleta de 4 a 12 colores, 16 filas de EXACTAMENTE 16 caracteres, contorno oscuro, luz desde arriba a la izquierda, sombreado y detalles. Usa "." para transparente.',
  addon: 'TAREA: crea un add-on completo (Behavior Pack BP y Resource Pack RP) según lo que pida el usuario. Usa generar_uuid para cada UUID, guardar_archivo_proyecto para CADA archivo (BP/manifest.json, RP/manifest.json con dependencia al BP, ítems, bloques, entidades, recetas, textures/item_texture.json o terrain_texture.json) y crear_textura para cada textura. Al final resume en 3 líneas y recuerda que se exporta con el botón de exportar.'
};
async function gemini(extra, fr) {
  const p = proj(), lista = Object.keys(p.files).slice(0, 60);
  const contents = p.chat.filter(m => m.r === 'u' || m.r === 'b').slice(-12).map(m => ({ role: m.r === 'u' ? 'user' : 'model', parts: [{ text: m.t }] }));
  while (contents.length && contents[0].role === 'model') contents.shift();
  if (fr && fr.length && contents.length) contents[contents.length - 1].parts.push(...fr.map(f => ({ inlineData: { mimeType: 'image/jpeg', data: f.split(',')[1] } })));
  const vid = fr && fr.length ? `\nEl usuario adjuntó ${fr.length} fotogramas clave (en orden cronológico) de un video de referencia: analiza forma, proporciones, colores y movimiento, y úsalos para recrear el modelo .geo.json, las animaciones (.animation.json) o las texturas del add-on.` : '';
  for (let paso = 0; paso < 8; paso++) {
    const sys = SYS + '\nFecha y hora actual del dispositivo del usuario: ' + ahora() + '.' + (lista.length ? '\nArchivos del proyecto actual: ' + lista.join(', ') : '') + (extra ? '\n' + extra : '') + vid;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey() }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, tools: TOOLS }) });
    const j = await res.json(); if (!res.ok) throw new Error(j.error ? j.error.message : res.status);
    addTokens(+((j.usageMetadata || {}).totalTokenCount) || 0);
    const parts = ((j.candidates || [])[0] || {}).content ? j.candidates[0].content.parts || [] : [], calls = parts.filter(x => x.functionCall);
    if (!calls.length) return parts.map(x => x.text || '').join('') || '(sin respuesta)';
    contents.push({ role: 'model', parts });
    contents.push({ role: 'user', parts: calls.map(x => { const r = runTool(x.functionCall.name, x.functionCall.args || {}); return { functionResponse: { name: x.functionCall.name, response: r && typeof r === 'object' ? r : { resultado: String(r) } } }; }) });
  }
  return '(La IA hizo demasiados pasos seguidos; intenta de nuevo con una petición más concreta.)';
}
async function ask(t, extra, fr) {
  add({ r: 'u', t: t + (fr ? `\n[Video de referencia: ${fr.length} fotogramas]` : '') });
  const bad = canAsk(); if (bad) return bot(bad);
  const tp = typing();
  try { const r = await gemini(extra, fr); tp.remove(); bot(r); }
  catch (e) { tp.remove(); bot('⚠️ No pude contactar a Gemini (' + e.message + ').' + (/not found|404|no longer|deprecat/i.test(e.message) ? ' Abre Configuración y toca «Actualizar lista de modelos».' : ' Puedes seguir con las plantillas del menú +.')); }
}
async function aiAction(kind) {
  const d = $('#inp').value.trim() || (prompt(PREG[kind], '') || '').trim(); if (!d) return;
  $('#inp').value = ''; await ask(d, EXTRA[kind], takeFrames());
}
async function send() {
  const t = $('#inp').value.trim(); if (!t && !frames) return;
  $('#inp').value = ''; $('#inp').style.height = 'auto';
  if (hasAI()) return ask(t || 'Analiza este video de referencia y recrea lo que veas como parte de un add-on de Minecraft Bedrock.', '', takeFrames());
  add({ r: 'u', t: t || '(video de referencia)' });
  if (frames) { takeFrames(); return bot('El video de referencia necesita IA: agrega tu API Key en Configuración' + (acct ? '.' : ' o inicia sesión.')); }
  const l = t.toLowerCase();
  if (/alarma/.test(l)) { const a = parseAlarma(t); return bot(a ? crearAlarma(a.h, a.m, a.msg) : 'No entendí la hora. Prueba: «pon una alarma a las 7:30».'); }
  if (/qu[eé] hora|hora es|qu[eé] d[ií]a|qu[eé] fecha|fecha de hoy/.test(l)) return bot('Son las ' + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) + ' del ' + new Date().toLocaleDateString('es-ES', { dateStyle: 'full' }) + '.');
  if (/^\s*(busca|buscar|encuentra|encontrar)/.test(l)) { const n = t.replace(/^\s*\w+\s+(la\s+|una\s+)?(carpeta\s+|archivo\s+)?(llamada\s+)?/i, '').trim(); return bot(n ? fmtBusqueda(storage('buscarCarpeta', n)) : 'Dime el nombre de la carpeta, por ejemplo: «busca portal gun 1.3».'); }
  if (/valid|json/.test(l)) { $('#inp').value = /^[\[{]/.test(t) ? t : ''; validar(); }
  else if (/textura|pixel/.test(l)) openTex();
  else if (/modelo|geo/.test(l)) newGeo();
  else if (/add-?on|manifest|nuevo|crear/.test(l)) newAddon();
  else bot('Sin API Key trabajo con plantillas locales. Toca **+** para crear un add-on, validar JSON, dibujar una textura o generar un modelo. También puedo buscar carpetas («busca portal gun 1.3») y crear alarmas. Para chatear con IA, agrega tu clave en Configuración.');
}
const ACT = { addon: () => hasAI() ? aiAction('addon') : newAddon(), json: validar, tex: () => hasAI() ? aiAction('tex') : openTex(), geo: () => hasAI() ? aiAction('geo') : newGeo(), undo: undoLast, imp: importar, vid: () => $('#vin').click() };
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
  paint(); paintAcct(); $('#set').close();
};

/* ---------- cuentas, roles y cuota diaria (Firebase Auth + Firestore) ---------- */
const ADMIN = 'cuxxgf@gmail.com', LIMIT = 1000;   // el correo del dueño no es secreto; NO hay contraseñas en el código
let db = null, acct = null, shared = '';           // acct = { uid, email, name, photo, role, used, offline }
const hoy = () => new Date().toISOString().slice(0, 10);   // fecha UTC (igual que firestore.rules)
const cfgOk = () => !!(window.firebase && window.FIREBASE_CONFIG && !/TU_|YOUR_/.test(window.FIREBASE_CONFIG.apiKey || 'TU_'));
const isAdmin = () => !!acct && (acct.role === 'admin' || (acct.email || '').toLowerCase() === ADMIN);
const apiKey = () => LS.af_k || shared;
const hasAI = () => !!apiKey();
const usingShared = () => !LS.af_k && !!shared;
function canAsk() {
  if (!hasAI()) return 'Necesitas una API Key: agrégala en Configuración.';
  if (usingShared() && acct && !isAdmin() && acct.used >= LIMIT) return 'Alcanzaste tu límite diario de 1,000 tokens. Se reinicia mañana (medianoche UTC). Mientras tanto, puedes poner tu propia API Key en Configuración para seguir sin límite.';
  return '';
}
function addTokens(n) {
  if (!n || !usingShared() || !acct || isAdmin() || acct.offline) return;
  acct.used += n; paintAcct();
  db.collection('users').doc(acct.uid).update({ tokensUsedToday: firebase.firestore.FieldValue.increment(n) }).catch(e => console.warn('tokens', e));
}
async function loadAccount(u) {
  const ref = db.collection('users').doc(u.uid), owner = (u.email || '').toLowerCase() === ADMIN;
  const base = { uid: u.uid, email: u.email || '', name: u.displayName || '', photo: u.photoURL || '' };
  try {
    const snap = await ref.get(); let d = snap.exists ? snap.data() : null;
    if (!d) { d = { email: u.email, role: owner ? 'admin' : 'user', tokensUsedToday: 0, lastResetDate: hoy() }; await ref.set(d); }
    else if (d.role !== 'admin' && d.lastResetDate !== hoy()) { d.tokensUsedToday = 0; d.lastResetDate = hoy(); await ref.update({ tokensUsedToday: 0, lastResetDate: d.lastResetDate }); }
    acct = { ...base, role: d.role, used: d.tokensUsedToday || 0 };
  } catch (e) { console.warn('firestore', e); acct = { ...base, role: owner ? 'admin' : 'user', used: 0, offline: true }; }
  LS.removeItem('af_local');
  try { const c = await db.collection('config').doc('ai').get(); shared = c.exists ? String(c.data().apiKey || '') : ''; } catch (e) { shared = ''; }
  paintAcct();
}
function paintAcct() {
  const name = acct ? (acct.name || acct.email.split('@')[0]) : 'Modo local';
  $('#aName').textContent = name; $('#aMailTxt').textContent = acct ? acct.email : 'Sin cuenta';
  $('#av').innerHTML = acct && acct.photo ? `<img src="${esc(acct.photo)}" alt="" referrerpolicy="no-referrer">` : esc((name[0] || '?').toUpperCase());
  const tok = $('#tok');
  if (!acct) tok.innerHTML = '';
  else if (isAdmin()) tok.innerHTML = '<span class="badge">Dueño • Tokens ∞</span>';
  else if (LS.af_k) tok.innerHTML = '<span class="mini">Usas tu propia API Key • sin límite</span>';
  else { const u = Math.min(acct.used, LIMIT); tok.innerHTML = `<div class="bar"><i style="width:${u / LIMIT * 100}%"></i></div><span class="mini">${acct.used.toLocaleString('en-US')} / 1,000 tokens hoy</span>`; }
  $('#out').hidden = !cfgOk(); $('#out').lastChild.textContent = acct ? 'Cerrar sesión' : 'Iniciar sesión';
}
const showAuth = () => { $('#auth').hidden = false; }, hideAuth = () => { $('#auth').hidden = true; $('#aErr').textContent = ''; $('#aPass').value = ''; };
const aErr = m => { $('#aErr').textContent = m; };
const errTxt = x => ({ 'auth/invalid-credential': 'Correo o contraseña incorrectos.', 'auth/wrong-password': 'Correo o contraseña incorrectos.', 'auth/user-not-found': 'Correo o contraseña incorrectos.', 'auth/email-already-in-use': 'Ese correo ya tiene cuenta: toca «Iniciar sesión».', 'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.', 'auth/invalid-email': 'El correo no es válido.', 'auth/network-request-failed': 'Sin conexión a internet.', 'auth/too-many-requests': 'Demasiados intentos. Espera un momento.' }[x.code] || x.message || String(x));
async function emailAuth(create) {
  const e = $('#aMail').value.trim(), pw = $('#aPass').value; if (!e || !pw) return aErr('Escribe tu correo y contraseña.');
  aErr(''); try { const a = firebase.auth(); create ? await a.createUserWithEmailAndPassword(e, pw) : await a.signInWithEmailAndPassword(e, pw); } catch (x) { aErr(errTxt(x)); }
}
async function googleLogin() {
  aErr(''); const FA = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.FirebaseAuthentication;
  try {
    if (FA) {
      const r = await FA.signInWithGoogle(), tk = r && r.credential && r.credential.idToken; if (!tk) throw new Error('Google no devolvió credenciales.');
      await firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(tk));
    } else await firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider());
  } catch (x) { if (!/cancel/i.test(String(x.message || x))) aErr('No se pudo entrar con Google: ' + errTxt(x) + (FA ? '' : ' (en la app instalada requiere el plugin de Google; usa correo y contraseña).')); }
}
function enterLocal(auto) { if (!auto) LS.af_local = '1'; acct = null; shared = ''; hideAuth(); paintAcct(); }
$('#gBtn').onclick = googleLogin; $('#liBtn').onclick = () => emailAuth(false); $('#suBtn').onclick = () => emailAuth(true); $('#localBtn').onclick = () => enterLocal(false);
$('#out').onclick = async () => { closeDrawer(); if (!acct) return showAuth(); try { await firebase.auth().signOut(); } catch (e) { } acct = null; shared = ''; paintAcct(); };
function initAuth() {
  if (!cfgOk()) return enterLocal(true);
  firebase.initializeApp(window.FIREBASE_CONFIG); db = firebase.firestore(); db.settings({ experimentalAutoDetectLongPolling: true, merge: true });
  firebase.auth().onAuthStateChanged(async u => { if (u) { await loadAccount(u); hideAuth(); } else { acct = null; shared = ''; paintAcct(); LS.af_local ? hideAuth() : showAuth(); } });
}

$('#ver').textContent = 'Creasalu IA v' + (window.AF_VERSION || '');
drawProj(); show(); paint(); paintAcct(); initAuth();
