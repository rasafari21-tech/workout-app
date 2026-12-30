'use strict';
/* global GRUPOS, EJ, SESIONES, PLAN, PERFIL_INICIAL, historialInicial, CREDITO_IMAGENES, ESCALERAS, EQUIV, SEGURIDAD, DB */

// ---------- Utilidades de fecha ----------
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const hoyStr = () => ymd(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const diasEntre = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaLarga = s => { const d = parse(s); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; };
const fechaCorta = s => { const d = parse(s); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, dec = 1) => (v == null || isNaN(v)) ? '—' : Number(v).toLocaleString('es-ES', { maximumFractionDigits: dec, minimumFractionDigits: 0 });

// ---------- Estado y guardado ----------
let S;

function estadoInicial() {
  const st = {
    v: 1, tema: 'claro', perfil: { ...PERFIL_INICIAL }, logs: {},
    medidas: [],
    pruebas: PLAN.pruebas.map(p => ({ d: '2026-12-14', k: p.k, v: p.ini, txt: p.inicio }))
  };
  const h = historialInicial();
  for (const [fecha, info] of Object.entries(h)) {
    const ses = sesionDe(fecha);
    const log = { items: {}, nota: info.nota || '' };
    for (const it of ses.items) {
      const ex = EJ[it.e];
      if (ex.tipo === 'info') { log.items[it.id] = { st: 'hecho', done: 0, sets: [] }; continue; }
      const det = (info.detalles || {})[it.e] || {};
      log.items[it.id] = { st: 'hecho', done: it.s, sets: det.sets ? det.sets.slice() : [], kg: det.kg ?? null, nota: det.nota || '' };
    }
    st.logs[fecha] = log;
  }
  return st;
}

async function cargar() {
  S = await DB.leer();
  if (!S || !S.v) { S = estadoInicial(); guardar(); }
  normalizar();
}
function normalizar() {
  S.perfil = { ...PERFIL_INICIAL, ...S.perfil };
  S.logs = S.logs || {}; S.medidas = S.medidas || []; S.pruebas = S.pruebas || [];
  S.vistas = S.vistas || {}; S.ajustes = S.ajustes || {};
}
function guardar() {
  DB.escribir(S);
  try { localStorage.setItem('workout-tema', S.tema); } catch (e) { /* nada */ }
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- Plan: sesión de un día ----------
function faseDe(fecha) {
  for (const f of PLAN.fases) if (fecha >= f.desde && fecha <= f.hasta) return f;
  if (fecha > PLAN.fin) return { id: 'intensidad', n: 'Después del plan', color: '#64748b', post: true };
  return null;
}

function sesionDe(fecha) {
  if (fecha < PLAN.inicio) return null;
  const d = parse(fecha);
  let key = PLAN.semana[d.getDay()];
  if (key === 'VIERNES') key = Math.floor(diasEntre(PLAN.inicio, fecha) / 7) % 2 === 0 ? 'TA' : 'TB';
  // El entrenador puede cambiar la sesión de un día concreto (plan-entrenador.json → sesiones)
  const PEd = typeof S !== 'undefined' && S && S.planEntrenador;
  if (PEd && PEd.sesiones && SESIONES[PEd.sesiones[fecha]]) key = PEd.sesiones[fecha];
  const base = SESIONES[key];
  const fase = faseDe(fecha);
  const fid = fase ? fase.id : 'base';
  const conBarra = fecha >= PLAN.barra;
  let items = base.items.map(it => ({ ...it, r: it.r ? it.r.slice() : null }));
  let notaBarra = null;
  // Más barra (desde el 18 dic): barra alta para dominadas y colgados, barra baja (cadera) para remo y flexiones
  if (fecha >= PLAN.barraVariada) {
    const cambia = (de, a, extra = {}) => { const it = items.find(i => i.e === de); if (it) Object.assign(it, { e: a }, extra); };
    if (key === 'TA') {
      cambia('remo_mochila', 'remo_barra', { d: 60 });
      cambia('flex_manos_silla', 'flex_barra', { d: 90 });
      // orden: barra alta (negativas) → barra baja (remo, inclinadas) → suelo/silla
      const orden = ['calentamiento', 'flex_neg3', 'dom_neg5', 'remo_barra', 'flex_barra', 'fondos', 'plancha'];
      items.sort((a, b) => orden.indexOf(a.e) - orden.indexOf(b.e));
    }
    if (key === 'TB') {
      cambia('retracciones', 'colgado_flex', { r: [10, 20], d: 90 });
      cambia('remo_inv', 'remo_barra', { d: 60 });
    }
    if (key === 'PA') cambia('dead_bug', 'elev_oblicuas_colgado', { s: 2, r: [6, 10], d: 60 });
    if (key === 'TA' || key === 'TB') notaBarra = ('Barra en dos alturas: alta para dominadas y colgados; a la altura de la cadera para remo' + (key === 'TA' ? ' y flexiones inclinadas' : '') + '. Revísala al moverla (carga el peso poco a poco). En la barra, nunca al fallo.');
  }
  const notas = [];
  if (notaBarra) notas.push(notaBarra);

  if (key === 'TA' || key === 'TB') {
    if (fid === 'volumen' || fid === 'intensidad') {
      let n = 0;
      for (const it of items) {
        if (EJ[it.e].tipo === 'info') continue;
        if (n < 2) it.s += 1;
        n++;
      }
      for (const it of items) if (it.e === 'dom_neg5') { it.e = 'dom_asist'; it.r = [5, 8]; it.nota = 'Fase volumen: las negativas pasan a asistidas.'; }
    }
    if (fid === 'intensidad') {
      for (const it of items) {
        if (it.e === 'flex_manos_silla' || it.e === 'flex_barra') { it.e = 'flex_pies_silla'; it.r = [6, 10]; it.nota = 'Fase intensidad: pies en la silla.'; }
        if (it.e === 'dom_asist') it.nota = 'Fase intensidad: la primera serie sin ayuda.';
      }
    }
    if (!conBarra) {
      const idx = items.findIndex(it => EJ[it.e].barra);
      items = items.filter(it => !EJ[it.e].barra);
      items.splice(idx, 0,
        { e: 'remo_mochila', s: 4, r: [10, 12], d: 60, nota: 'Sin barra: sustituye a dominadas y colgados.' },
        { e: 'superman', s: 3, r: [12, 12], d: 60, nota: 'Sin barra: sustituye a dominadas y colgados.' });
      notas.push('Sin barra (llegó el miércoles 16 dic): dominadas y colgados cambiados por remo con mochila 4x10-12 y superman 3x12.');
    }
  }
  if (key === 'PA' && !conBarra) {
    for (const it of items) if (it.e === 'elev_rod_colgado') { it.e = 'elev_piernas'; it.nota = 'Sin barra: elevaciones de piernas acostado o reverse crunch.'; }
  }
  if (key === 'CC' && !conBarra) {
    for (const it of items) if (it.e === 'dom_neg') { it.e = 'superman'; it.r = [12, 12]; it.nota = 'Sin barra: superman.'; }
  }
  if (fid === 'intensidad') {
    for (const it of items) if (EJ[it.e].peso) it.nota = (it.nota ? it.nota + ' ' : '') + 'Fase intensidad: más peso en la mochila (10-12 kg).';
  }
  // ids únicos
  const vistos = {};
  for (const it of items) { vistos[it.e] = (vistos[it.e] || 0) + 1; it.id = vistos[it.e] > 1 ? `${it.e}_${vistos[it.e]}` : it.e; }
  // Ajustes automáticos del plan (por la revisión de sesiones anteriores)
  for (const it of items) {
    it.planE = it.e;
    const r = S && S.reemplazos && S.reemplazos[it.e];
    if (r && fecha >= r.desde && EJ[r.e] && (fecha >= PLAN.barra || !EJ[r.e].barra)) { it.e = r.e; it.nota = `Ajustado el ${fechaCorta(r.desde)} por tu progreso (en el plan: ${EJ[it.planE].n}).`; }
  }
  // Ajustes del entrenador (archivo datos/plan-entrenador.json del repositorio privado)
  const PE = S && S.planEntrenador;
  if (PE && Array.isArray(PE.ajustes)) for (const it of items) {
    for (const aj of PE.ajustes) {
      if (!(aj.e === it.planE || aj.e === it.e) || fecha < aj.desde || (aj.hasta && fecha > aj.hasta) || (aj.sesion && aj.sesion !== key)) continue;
      if (aj.nuevo && EJ[aj.nuevo] && (fecha >= PLAN.barra || !EJ[aj.nuevo].barra)) it.e = aj.nuevo;
      if (aj.s) it.s = aj.s; if (aj.r) it.r = aj.r.slice(); if (aj.d != null) it.d = aj.d;
      it.entrenador = aj.nota || 'Ajustado por tu entrenador.'; it.nota = '📋 ' + it.entrenador;
    }
  }
  const sust = (S && S.logs[fecha] && S.logs[fecha].sust) || {};
  for (const it of items) if (sust[it.id] && EJ[sust[it.id]]) {
    it.orig = it.e; it.e = sust[it.id];
    if (EJ[it.e].tipo !== EJ[it.orig].tipo) it.r = EJ[it.e].tipo === 'tiempo' ? [20, 30] : [5, 10];
    it.nota = `Sustituido hoy (en el plan: ${EJ[it.orig].n}).`;
  }
  if (S && enDescarga(fecha)) {
    for (const it of items) if (EJ[it.e].tipo !== 'info' && it.s > 1) { it.s = Math.ceil(it.s / 2); it.descarga = true; }
    notas.push('Semana de descarga: la mitad de series, sin subir repeticiones ni peso, terminando con 3 o más en reserva.');
  } else if (PEd && PEd.dias && PEd.dias[fecha]) {
    const dd = PEd.dias[fecha];
    for (const it of items) if (EJ[it.e].tipo !== 'info' && it.s > 1) { it.s = Math.max(1, it.s - (dd.menosSeries || 1)); it.ligera = true; }
    notas.push(dd.nota || 'Sesión de vuelta: una serie menos por ejercicio y 2-3 en reserva.');
  } else if (S && S.logs[fecha] && S.logs[fecha].disp && S.logs[fecha].disp.semaforo === 'amarillo') {
    for (const it of items) if (EJ[it.e].tipo !== 'info' && it.s > 1) { it.s -= 1; it.ligera = true; }
    notas.push('Día ligero (disposición en amarillo): una serie menos por ejercicio, misma carga y variante, 2-3 en reserva y sin progresar.');
  }
  return { key, n: base.n, corto: base.corto, circuito: !!base.circuito, items, fase, notas };
}

function enDescarga(fecha) { return (S.descargas || []).concat(S.sinDescargaPlan ? [] : (PLAN.descargas || [])).some(d => fecha >= d.desde && fecha <= d.hasta); }
const contable = it => EJ[it.e].tipo !== 'info';
function logItem(fecha, id) {
  const l = S.logs[fecha] = S.logs[fecha] || { items: {}, nota: '' };
  return l.items[id] = l.items[id] || { st: null, done: 0, sets: [], kg: null, nota: '' };
}
function peekItem(fecha, id) { return S.logs[fecha] && S.logs[fecha].items[id]; }
function pctItem(it, li) {
  if (!li) return 0;
  if (li.st === 'hecho') return 1;
  if (li.st === 'no') return 0;
  return Math.min(li.done || 0, it.s) / it.s;
}
function pctDia(fecha) {
  const ses = sesionDe(fecha);
  if (!ses || !S.logs[fecha]) return null;
  const its = ses.items.filter(contable);
  if (!its.length) return null;
  const algo = its.some(it => { const li = peekItem(fecha, it.id); return li && (li.st || li.done); });
  if (!algo) return null;
  return Math.round(100 * its.reduce((a, it) => a + pctItem(it, peekItem(fecha, it.id)), 0) / its.length);
}

// ---------- Récords, rachas y descarga ----------
function entradas(excluir) {
  const out = [];
  for (const f of Object.keys(S.logs).sort()) {
    const ses = sesionDe(f); if (!ses) continue;
    for (const it of ses.items) {
      if (excluir && excluir.f === f && excluir.id === it.id) continue;
      const li = peekItem(f, it.id); if (!li || !li.sets) continue;
      const sets = li.sets.slice(0, it.s).filter((v, k) => v != null && !(li.est || [])[k]);
      if (sets.length) out.push({ f, e: it.e, ligera: !!(it.ligera || it.descarga), sets, kg: li.kg || null, tiempo: EJ[it.e].tipo === 'tiempo' });
    }
  }
  return out;
}
function recordsDe(f) { return calcularRecords(entradas()).lista.filter(r => r.f === f); }
const semanaDe = fecha => { const d = parse(fecha); return addDays(fecha, -((d.getDay() + 6) % 7)); };
function infoRacha(hasta = hoyStr()) {
  const semanas = [];
  for (let lunes = semanaDe(PLAN.inicio); lunes <= hasta; lunes = addDays(lunes, 7)) {
    let hechas = 0;
    for (let i = 0; i < 6; i++) { const f = addDays(lunes, i); if ((pctDia(f) || 0) >= 80) hechas++; }
    semanas.push({ lunes, hechas, total: 6, cerrada: addDays(lunes, 6) < hasta });
  }
  return rachaSemanal(semanas, 1);
}
function chipRacha() {
  const r = infoRacha(), w = r.estaSemana;
  if (!w) return '';
  const falta = Math.max(0, 5 - w.hechas);
  const msg = r.actual > 0 ? `🔥 Racha: ${r.actual} ${r.actual === 1 ? 'semana' : 'semanas'}` : (r.mejor > 0 ? '🌱 Nueva semana, nueva racha' : '🌱 Empieza tu racha');
  return `<div class="racha"><b>${msg}</b><span>Esta semana ${w.hechas}/6 · ${falta ? `faltan ${falta} para contar (1 comodín)` : 'semana cumplida ✓'}${r.mejor ? ` · mejor: ${r.mejor}` : ''}</span></div>`;
}
function sugerirDescarga() {
  const series = {};
  for (const en of entradas().filter(x => !x.ligera)) (series[en.e] = series[en.e] || []).push(Math.max(...en.sets));
  const rirs = [];
  for (const f of Object.keys(S.logs).sort().slice(-6)) for (const li of Object.values(S.logs[f].items || {})) for (const r of li.rir || []) if (r != null) rirs.push(r);
  return debeDescargar(series, rirs);
}

const repsTxt = (it) => {
  const ex = EJ[it.e];
  if (ex.tipo === 'intervalos') return '10 min';
  if (ex.tipo === 'cardio') return `${it.r[0]}-${it.r[1]} min`;
  const r = it.r[0] === it.r[1] ? `${it.r[0]}` : `${it.r[0]}-${it.r[1]}`;
  return ex.tipo === 'tiempo' ? `${r} s` : r;
};
const descripcion = it => {
  const ex = EJ[it.e];
  if (ex.tipo === 'info') return '5-8 min';
  if (ex.tipo === 'intervalos' || ex.tipo === 'cardio') return repsTxt(it);
  return `${it.s} × ${repsTxt(it)}${ex.lado ? ' por lado' : ''}${it.d ? ` · ${it.d} s` : ''}`;
};

// ---------- Imágenes (© Gym visual) ----------
const imgSrc = (ex, tipo) => `img/gv/${ex.img}.${tipo}`;
function etiquetasMusculos(ex) {
  if (!ex.g || !ex.g.length) return '';
  return `<div class="musculos">${ex.g.map(g => `<span class="mus p">${GRUPOS[g]}</span>`).join('')}${(ex.g2 || []).map(g => `<span class="mus s">${GRUPOS[g]}</span>`).join('')}</div>`;
}

// ---------- Anillos ----------
function anillo(frac, grande, peque, { color = 'var(--acento)', id = '', clase = '' } = {}) {
  const r = 42, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
  return `<div class="anillo ${clase}" ${id ? `id="${id}"` : ''}>
    <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${r}" class="pista"/>
    <circle cx="50" cy="50" r="${r}" class="arco" stroke="${color}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" transform="rotate(-90 50 50)"/></svg>
    <div class="anillo-txt"><b>${grande}</b><small>${peque}</small></div></div>`;
}

// ---------- Sonido, vibración, pantalla encendida ----------
let actx;
function audioOn() {
  try {
    // iPhone: que suene aunque el interruptor de silencio esté activado (Safari 17+)
    if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback';
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) { /* sin audio */ }
}
function pitido(veces = 3, freq = 880) {
  if (!actx) return;
  for (let i = 0; i < veces; i++) {
    const t = actx.currentTime + i * 0.35, o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = freq; o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.3);
  }
}
function vibrar(patron = [300, 150, 300, 150, 300]) {
  // iPhone no permite vibrar desde la web: se avisa con un destello de pantalla completa.
  // (La vibración háptica solo sale al tocar el interruptor nativo del botón «Serie hecha».)
  if (navigator.vibrate) navigator.vibrate(patron);
  const d = document.getElementById('destello');
  if (d) { d.classList.remove('ver'); void d.offsetWidth; d.classList.add('ver'); }
}
function hablar(txt) {
  if (!S || !S.ajustes.voz || !('speechSynthesis' in window)) return;
  try {
    const u = new SpeechSynthesisUtterance(txt); u.lang = 'es-ES'; u.rate = 1.05;
    const v = speechSynthesis.getVoices().find(x => x.lang && x.lang.startsWith('es'));
    if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { /* sin voz */ }
}
let wakeLock = null;
async function pantallaEncendida(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (T.fin || IV.fin)) pantallaEncendida(true); });

// ---------- Temporizador de descanso / tiempo ----------
const T = { fin: 0, total: 0, pausa: null, etiqueta: '', alTerminar: null };
let tick = null;
function iniciarTimer(seg, etiqueta, alTerminar) {
  audioOn();
  T.total = seg; T.fin = Date.now() + seg * 1000; T.pausa = null; T.etiqueta = etiqueta; T.alTerminar = alTerminar || null;
  pantallaEncendida(true); bucle();
}
function restante() { return T.pausa != null ? T.pausa : Math.max(0, (T.fin - Date.now()) / 1000); }
function pausarTimer() {
  if (!T.fin && T.pausa == null) return;
  if (T.pausa != null) { T.fin = Date.now() + T.pausa * 1000; T.pausa = null; bucle(); }
  else { T.pausa = restante(); T.fin = 0; }
  pintarTimer();
}
function pararTimer() { T.fin = 0; T.pausa = null; T.total = 0; T.alTerminar = null; pintarTimer(); if (!IV.fin) pantallaEncendida(false); }
function bucle() {
  clearInterval(tick);
  tick = setInterval(() => {
    if (T.fin) {
      const seg = Math.ceil((T.fin - Date.now()) / 1000);
      if (seg <= 3 && seg >= 1 && T.dicho !== seg) { T.dicho = seg; hablar(String(seg)); }
    }
    if (T.fin && Date.now() >= T.fin) {
      const cb = T.alTerminar; T.fin = 0; T.pausa = null; T.total = 0; T.alTerminar = null;
      pitido(3); vibrar(); hablar('¡Tiempo! A por la siguiente serie');
      toast('⏰ ¡Tiempo! A por la siguiente serie');
      if (cb) cb();
      if (!IV.fin) pantallaEncendida(false);
    }
    pintarTimer(); pintarIntervalos();
    if (!T.fin && !IV.fin) clearInterval(tick);
  }, 250);
}
const mmss = s => { s = Math.ceil(s); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
function pintarTimer() {
  const r = restante(), activo = T.fin || T.pausa != null;
  const bar = document.getElementById('barra-timer');
  if (bar) {
    bar.hidden = !activo;
    if (activo) bar.querySelector('.bt-txt').textContent = `${T.etiqueta} · ${mmss(r)}${T.pausa != null ? ' (pausa)' : ''}`;
  }
  const a = document.getElementById('anillo-descanso');
  if (a) {
    const dflt = Number(a.dataset.seg || 0);
    const frac = activo ? r / (T.total || 1) : 1;
    const c = 2 * Math.PI * 42;
    a.querySelector('.arco').setAttribute('stroke-dashoffset', c * (1 - frac));
    a.querySelector('b').textContent = activo ? mmss(r) : mmss(dflt);
    a.querySelector('small').textContent = activo ? (T.pausa != null ? 'pausa' : 'descanso') : 'descanso';
    a.classList.toggle('corriendo', !!T.fin);
  }
}

// Intervalos 30/30 x 10 min
const IV = { fin: 0, inicio: 0, ultimaFase: -1 };
function iniciarIntervalos() {
  audioOn(); IV.inicio = Date.now(); IV.fin = IV.inicio + 600000; IV.ultimaFase = 0; pitido(1, 1000);
  pantallaEncendida(true); bucle(); pintarIntervalos();
}
function pararIntervalos() { IV.fin = 0; pintarIntervalos(); if (!T.fin) pantallaEncendida(false); }
function pintarIntervalos() {
  const el = document.getElementById('intervalos');
  if (IV.fin && Date.now() >= IV.fin) {
    IV.fin = 0; pitido(4, 660); vibrar(); toast('✅ Intervalos terminados');
    const f = el && el.dataset.fecha, id = el && el.dataset.id;
    if (f && id) { const li = logItem(f, id); li.st = 'hecho'; li.done = 1; guardar(); render(); }
  }
  if (IV.fin) {
    const t = (Date.now() - IV.inicio) / 1000, fase = Math.floor(t / 30);
    if (fase !== IV.ultimaFase) { IV.ultimaFase = fase; pitido(fase % 2 === 0 ? 2 : 1, fase % 2 === 0 ? 1000 : 600); vibrar([200]); hablar(fase % 2 === 0 ? INTERVALOS_SIN_SALTO[Math.floor(fase / 2) % INTERVALOS_SIN_SALTO.length].n : 'Suave'); }
  }
  if (!el) return;
  if (!IV.fin) { el.innerHTML = `<button class="btn grande" data-accion="iv-start">▶ Empezar 10 min (30 s / 30 s)</button>`; return; }
  const t = (Date.now() - IV.inicio) / 1000, fase = Math.floor(t / 30), dentro = 30 - (t % 30);
  const fuerte = fase % 2 === 0, bloque = INTERVALOS_SIN_SALTO[Math.floor(fase / 2) % INTERVALOS_SIN_SALTO.length];
  el.innerHTML = `<div class="iv ${fuerte ? 'fuerte' : 'suave'}"><div class="iv-fase">${fuerte ? 'RÁPIDO · ' + esc(bloque.n) : 'Suave · marcha en el sitio'}</div>
    ${fuerte ? `<div class="iv-cue">${esc(bloque.c)}</div>` : ''}
    <div class="iv-num">${Math.ceil(dentro)}</div><div>Intervalo ${Math.floor(fase / 2) + 1} de 10 · quedan ${mmss((IV.fin - Date.now()) / 1000)}</div></div>
    <button class="btn" data-accion="iv-stop">■ Detener</button>`;
}

// ---------- Avisos ----------
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('ver');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('ver'), 3200);
}

// ---------- Gráfica de líneas (SVG) ----------
function grafica(puntos, { unidad = '', meta = null, metaTxt = '', titulo = '', tendencia = false, proyeccion = null } = {}) {
  puntos = puntos.filter(p => p.y != null && !isNaN(p.y)).sort((a, b) => a.x < b.x ? -1 : 1);
  const tend = tendencia ? mediaMovil(puntos, 7) : null;
  if (!puntos.length) return `<p class="vacio">Aún no hay datos${titulo ? ' de ' + esc(titulo.toLowerCase()) : ''}.</p>`;
  const W = 340, H = 190, L = 38, R = 14, T0 = 14, B = 28;
  let ys = puntos.map(p => p.y); if (meta != null) ys = ys.concat(meta);
  if (proyeccion) ys = ys.concat(proyeccion.map(p => p.y));
  let min = Math.min(...ys), max = Math.max(...ys);
  if (min === max) { min -= 1; max += 1; }
  const padY = (max - min) * 0.12; min -= padY; max += padY;
  if (Math.min(...ys) >= 0 && min < 0) min = 0;
  const xs = puntos.map(p => p.x).concat(proyeccion ? proyeccion.map(p => p.x) : []).sort();
  const x0 = parse(xs[0]), x1 = parse(xs[xs.length - 1]), span = Math.max(1, (x1 - x0));
  const X = p => xs.length === 1 ? (L + (W - R)) / 2 : L + (W - L - R) * ((parse(p.x) - x0) / span);
  const Y = v => T0 + (H - T0 - B) * (1 - (v - min) / (max - min));
  const ticks = [0, 1, 2, 3].map(i => min + (max - min) * i / 3);
  const dec = (max - min) < 6 ? 1 : 0;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="graf">`;
  for (const t of ticks) s += `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" class="rejilla"/><text x="${L - 6}" y="${Y(t) + 4}" class="eje" text-anchor="end">${num(t, dec)}</text>`;
  if (meta != null) s += `<line x1="${L}" x2="${W - R}" y1="${Y(meta)}" y2="${Y(meta)}" class="meta"/><text x="${W - R}" y="${Y(meta) - 5}" class="eje" text-anchor="end">Meta ${esc(metaTxt || num(meta))}${unidad ? ' ' + unidad : ''}</text>`;
  s += `<text x="${L}" y="${H - 8}" class="eje">${fechaCorta(xs[0])}</text>`;
  if (xs.length > 1) s += `<text x="${W - R}" y="${H - 8}" class="eje" text-anchor="end">${fechaCorta(xs[xs.length - 1])}</text>`;
  if (proyeccion) s += `<line x1="${X(proyeccion[0])}" y1="${Y(proyeccion[0].y)}" x2="${X(proyeccion[1])}" y2="${Y(proyeccion[1].y)}" class="proy"/>`;
  if (tend && tend.length > 1) s += `<polyline class="linea" points="${tend.map(p => `${X(p)},${Y(p.y)}`).join(' ')}"/>`;
  else if (!tend && puntos.length > 1) s += `<polyline class="linea" points="${puntos.map(p => `${X(p)},${Y(p.y)}`).join(' ')}"/>`;
  puntos.forEach(p => {
    s += `<circle cx="${X(p)}" cy="${Y(p.y)}" r="4.5" class="punto${tend ? ' crudo' : ''}"/>`;
    s += `<circle cx="${X(p)}" cy="${Y(p.y)}" r="14" class="hit" data-tip="${esc(fechaCorta(p.x))}: ${esc(num(p.y))}${unidad ? ' ' + unidad : ''}${p.extra ? ' · ' + esc(p.extra) : ''}"/>`;
  });
  s += '</svg>';
  const ult = puntos[puntos.length - 1];
  const ultT = tend ? tend[tend.length - 1] : null;
  return `<div class="graf-caja ${tend ? 'neutra' : ''}">${s}<div class="tip">${tend ? `Media de 7 días: <b>${num(ultT.y)} ${unidad}</b> · último dato ${num(ult.y)} ${unidad}` : `Último: ${fechaCorta(ult.x)} · <b>${num(ult.y)}${unidad ? ' ' + unidad : ''}</b>`} <span class="tip-ayuda">(toca un punto)</span></div>
    ${tend ? '<p class="ayuda">Línea = media de 7 días; puntos = cada pesaje. Fíjate en la tendencia, no en el dato de un día.</p>' : ''}</div>`;
}

// ---------- Router ----------
const app = () => document.getElementById('vista');
let ruta = [];
function ir(h) { location.hash = h; }
window.addEventListener('hashchange', render);

function render() {
  const h = (location.hash || '#/hoy').slice(2).split('/');
  ruta = h;
  const v = h[0] || 'hoy';
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('activa', t.dataset.v === (v === 'ej' ? 'hoy' : v)));
  let html = '';
  if (v === 'hoy') html = vistaHoy(h[1] || hoyStr());
  else if (v === 'ej') html = vistaEjercicio(h[1], h[2]);
  else if (v === 'cal') html = vistaCalendario(h[1]);
  else if (v === 'prog') html = vistaProgreso(h[1]);
  else if (v === 'perfil') html = vistaPerfil();
  else if (v === 'fin') html = vistaResumen(h[1] || hoyStr());
  else if (v === 'final') html = vistaFinal();
  else html = vistaHoy(hoyStr());
  app().innerHTML = html;
  document.body.classList.toggle('con-accion', !!document.querySelector('.accion-fija'));
  if (ruta.join('/') !== render.ultima) window.scrollTo(0, 0);
  render.ultima = ruta.join('/');
  pintarTimer(); pintarIntervalos();
}

// ---------- Vista: Hoy ----------
function vistaHoy(fecha) {
  const ses = sesionDe(fecha);
  const esHoy = fecha === hoyStr();
  let h = `<header class="cab"><button class="ico" data-ir="#/hoy/${addDays(fecha, -1)}" aria-label="Día anterior">‹</button>
    <div class="cab-c"><h1>${esHoy ? 'Hoy' : esc(fechaLarga(fecha).split(' ')[0])}</h1><p>${esc(fechaLarga(fecha))}</p></div>
    <button class="ico" data-ir="#/hoy/${addDays(fecha, 1)}" aria-label="Día siguiente">›</button></header>`;
  if (!esHoy) h += `<button class="chip" data-ir="#/hoy">Volver a hoy</button>`;
  if (fecha >= PLAN.inicio) h += chipRacha();
  if (fecha >= PLAN.inicio && fecha <= hoyStr()) h += tarjetaDisposicion(fecha);
  if (!ses) return h + `<div class="tarjeta"><p>El plan empieza el lunes 14 de diciembre de 2026.</p></div>`;
  const pct = pctDia(fecha) ?? 0;
  const f = ses.fase;
  h += `<section class="tarjeta resumen">
    <div><span class="fase" style="--c:${f ? f.color : '#64748b'}">${f ? 'Fase ' + esc(f.n) : ''}</span>
    <h2>${esc(ses.n)}</h2><p class="sub">${ses.key === 'DE' ? 'Descanso total: recupera y duerme 8-10 h' : '45-60 min'}${f && f.desc ? ' · ' + esc(f.desc) : ''}</p></div>
    ${anillo(pct / 100, pct + '%', 'completado')}</section>`;
  for (const n of ses.notas) h += `<div class="aviso">🔧 ${esc(n)}</div>`;
  if (enDescarga(fecha)) {
    if (esHoy) h += `<div class="aviso descarga">🧘 Estás en semana de descarga. <button class="chip" data-accion="descarga-fin">Terminar descarga</button></div>`;
  } else if (esHoy && S.descargaIgnorada !== semanaDe(fecha)) {
    const d = sugerirDescarga();
    if (d.si) h += `<div class="aviso descarga">📉 ${d.bajan.length ? `Tus repeticiones bajan dos sesiones seguidas en ${esc(d.bajan.map(e => EJ[e].n).join(', '))}` : 'Muchas series al fallo últimamente'}. Una semana de descarga (la mitad de series) puede ayudarte a recuperar.
      <div class="fila-btn"><button class="btn" data-accion="descarga-on">Activar 7 días</button><button class="btn sec" data-accion="descarga-no">Ahora no</button></div></div>`;
  }
  const pe = S.planEntrenador;
  if (pe && pe.mensaje && esHoy) h += `<div class="aviso entrenador">📋 <b>Tu entrenador</b> (${esc(fechaCorta(String(pe.actualizado).slice(0, 10)))}): ${esc(pe.mensaje)}</div>`;
  if (PLAN.tests.includes(fecha)) h += tarjetaTests(fecha);
  if (S.ajustes.ggt && esHoy && fecha >= PLAN.barra) h += tarjetaGGT(fecha);
  if (esHoy && fecha >= PLAN.fin) h += `<button class="btn ancho" data-ir="#/final">🏁 Ver el resumen final del plan</button>`;
  if (parse(fecha).getDay() === 0) h += resumenSemanal(fecha);
  if (S.logs[fecha] && S.logs[fecha].inicio && ses.key !== 'DE') h += `<button class="btn sec ancho" data-ir="#/fin/${fecha}">📋 Ver resumen de la sesión</button>`;
  if (esHoy && Object.keys(S.logs).length > 2 && (!S.ultimaCopia || diasEntre(S.ultimaCopia.slice(0, 10), fecha) >= 7)) {
    h += `<div class="aviso copia">💾 ${S.ultimaCopia ? 'Hace más de una semana de tu última copia.' : 'Aún no has hecho ninguna copia de tus datos.'} <button class="chip" data-accion="exportar">Hacer copia</button></div>`;
  }
  if (ses.circuito) {
    const vueltasHechas = Math.min(...ses.items.filter(i => contable(i) && EJ[i.e].tipo !== 'intervalos').map(i => { const li = peekItem(fecha, i.id); return li ? (li.st === 'hecho' ? i.s : (li.done || 0)) : 0; }));
    const nV = Math.max(...ses.items.filter(i => contable(i) && EJ[i.e].tipo !== 'intervalos').map(i => i.s));
    h += `<section class="tarjeta vueltas"><h3>🔁 Vueltas completadas</h3><p class="ayuda">Toca cuántas vueltas completas hiciste: se registran las repeticiones del plan en cada ejercicio. Si en alguno hiciste menos, entra y corrígelo.</p>
      <div class="chips">${Array.from({ length: nV + 1 }, (_, n) => `<button class="chip ${n === vueltasHechas ? 'act' : ''}" data-accion="vueltas" data-f="${fecha}" data-n="${n}">${n}</button>`).join('')}</div></section>`;
  }
  if (ses.circuito) h += `<div class="aviso">🔁 4 vueltas: 5 flexiones, 2 dominadas negativas, 15 sentadillas, 10 remos por lado, 12 fondos, 30 s hollow hold. 2 min de descanso entre vueltas. Luego 10 min de intervalos <b>sin saltos</b> (30 s rápido / 30 s suave; la app te dice qué hacer en cada bloque).</div>`;
  h += '<div class="lista">';
  ses.items.forEach((it, i) => {
    const ex = EJ[it.e], li = peekItem(fecha, it.id) || {};
    const st = li.st, done = li.done || 0;
    let dots = '';
    if (contable(it) && it.s > 1) dots = `<div class="dots">${Array.from({ length: it.s }, (_, k) => `<i class="${k < done || st === 'hecho' ? 'on' : ''}"></i>`).join('')}<span>${st === 'hecho' ? it.s : Math.min(done, it.s)}/${it.s}</span></div>`;
    const grupos = (ex.g || []).map(g => GRUPOS[g]).join(' · ');
    h += `<article class="ej ${st === 'hecho' ? 'hecho' : ''} ${st === 'no' ? 'nohecho' : ''}">
      <button class="ej-main" data-ir="#/ej/${fecha}/${it.id}">
        <div class="ej-thumb">${ex.img ? `<img src="${imgSrc(ex, 'jpg')}" alt="" loading="lazy" width="180" height="180">` : '<div class="ej-icono">' + (ex.tipo === 'info' ? '🔥' : '🚶') + '</div>'}</div>
        <div class="ej-info"><small>${i ? i + '. ' : ''}${esc(grupos || (ex.tipo === 'info' ? 'Preparación' : ''))}</small><h3>${esc(ex.n)}</h3>
          <p>${esc(objetivoReducido(fecha, it) || descripcion(it))}</p>${it.nota ? `<p class="nota">${esc(it.nota)}</p>` : ''}${dots}</div>
      </button>
      <div class="ej-acc">
        <button class="mini si ${st === 'hecho' ? 'act' : ''}" data-accion="st" data-f="${fecha}" data-id="${it.id}" data-st="hecho" aria-label="Hecho">✓</button>
        <button class="mini no ${st === 'no' ? 'act' : ''}" data-accion="st" data-f="${fecha}" data-id="${it.id}" data-st="no" aria-label="No hecho">✕</button>
      </div></article>`;
  });
  h += '</div>';
  const nota = (S.logs[fecha] && S.logs[fecha].nota) || '';
  h += `<section class="tarjeta"><h3>Notas del día</h3><textarea data-campo="nota-dia" data-f="${fecha}" rows="3" placeholder="Cómo te sentiste, cambios…">${esc(nota)}</textarea></section>`;
  h += `<details class="tarjeta"><summary>📋 Reglas del plan</summary><ul>${PLAN.reglas.map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>`;
  return h;
}

function tarjetaGGT(fecha) {
  const regs = S.pruebas.filter(r => r.k === 'dominadas').sort((a, b) => a.d < b.d ? -1 : 1);
  const max = regs.length ? regs[regs.length - 1].v : 2;
  const n = Math.max(1, Math.floor(max * 0.5)), hechas = (S.ggt || {})[fecha] || [], tope = 5;
  return `<section class="tarjeta ggt"><h3>🧲 Grease the groove · dominadas</h3>
    <p class="ayuda">Series muy fáciles durante el día (la mitad de tu máximo: <b>${n}</b>), lejos del fallo y separadas al menos 1 h. No cuentan para el % del día. Hoy: <b>${hechas.length}/${tope}</b>.</p>
    ${hechas.length < tope ? `<button class="btn" data-accion="ggt" data-n="${n}">＋ Serie de ${n}</button>` : '<p>✓ Tope de hoy alcanzado. Descansa.</p>'}</section>`;
}
function tarjetaTests(fecha) {
  const ya = S.pruebas.filter(r => r.d === fecha);
  const ks = ['flexiones', 'dominadas', 'plancha'];
  return `<section class="tarjeta test"><h3>📏 Día de test</h3><p class="ayuda">Después del calentamiento, haz un máximo de cada uno con buena técnica (descansa 3 min entre ellos). ${fecha < PLAN.barra ? 'Sin barra todavía: deja las dominadas vacías.' : ''}</p>
    <form class="form-tests" data-form="tests" data-f="${fecha}">${ks.map(k => { const p = PLAN.pruebas.find(x => x.k === k), r = ya.find(x => x.k === k);
      return `<label>${esc(p.n)} (${p.u})<input name="${k}" type="number" inputmode="numeric" min="0" value="${r ? r.v : ''}" placeholder="meta ${p.metaTxt || p.meta}"></label>`; }).join('')}
    <button class="btn">Guardar test</button></form></section>`;
}
// ---------- Disposición antes de la sesión (índice de Hooper) ----------
function sumasDispPrevias(fecha) {
  return Object.keys(S.logs).filter(f => f < fecha && f >= addDays(fecha, -14) && S.logs[f].disp).map(f => S.logs[f].disp.suma);
}
function tarjetaDisposicion(fecha) {
  const ses = sesionDe(fecha); if (!ses || ses.key === 'DE') return '';
  const d = S.logs[fecha] && S.logs[fecha].disp;
  if (d && !(render.editarDisp === fecha)) {
    const ic = { verde: '🟢', amarillo: '🟡', rojo: '🔴' }[d.semaforo];
    return `<div class="disp disp-${d.semaforo}"><div><b>${ic} Disposición: ${d.semaforo}</b> <small>(Hooper ${d.suma}/28${d.horas ? ` · ${d.horas} h de sueño` : ''})</small><p>${esc(d.motivo)}</p>${d.sensacion ? `<p>«${esc(d.sensacion)}»</p>` : ''}</div><button class="chip" data-accion="disp-editar" data-f="${fecha}">Editar</button></div>`;
  }
  const v = (k, def) => d && d[k] != null ? d[k] : def;
  const escala = (k, t) => `<label class="esc">${t}<div class="esc-op">${[1, 2, 3, 4, 5, 6, 7].map(n => `<input type="radio" name="${k}" value="${n}" id="${k}${n}" ${Number(v(k, 0)) === n ? 'checked' : ''} required><label for="${k}${n}" class="n${n}">${n}</label>`).join('')}</div><div class="esc-ext"><span>😀 muy bien</span><span>muy mal 😣</span></div></label>`;
  return `<section class="tarjeta dispf"><h3>¿Cómo llegas hoy? (30 s)</h3><p class="ayuda"><b>Ojo: 1 = muy bien, 7 = muy mal</b> en todas (ej.: si dormiste genial, marca 1 en sueño). Decide si hoy es sesión normal, ligera o de descanso.</p>
    <form data-form="disp" data-f="${fecha}">${escala('sueno', 'Calidad del sueño')}${escala('estres', 'Estrés')}${escala('fatiga', 'Fatiga general')}${escala('agujetas', 'Agujetas')}
    <label>Horas dormidas<input name="horas" type="number" inputmode="decimal" step="0.5" min="0" max="14" value="${v('horas', '')}" placeholder="8.5"></label>
    <label class="ajuste"><input type="checkbox" name="dolor" ${v('dolor', false) ? 'checked' : ''}> Dolor en una articulación o hueso (no agujetas)</label>
    <div class="form-fila"><input name="dolorZona" type="text" placeholder="Zona (si hay dolor)" value="${esc(v('dolorZona', ''))}"><input name="dolorInt" type="number" min="0" max="10" placeholder="Intensidad 0-10" value="${v('dolorInt', '')}"></div>
    <label class="ajuste"><input type="checkbox" name="enfermo" ${v('enfermo', false) ? 'checked' : ''}> Fiebre, mareo, dolor en el pecho o me noto enfermo</label>
    <label>¿Cómo te sientes hoy? (con tus palabras)<textarea name="sensacion" rows="2" placeholder="Ej.: dormí bien pero me molesta un poco el codo">${esc(v('sensacion', ''))}</textarea></label>
    <button class="btn ancho">Guardar</button></form></section>`;
}

// ---------- Revisión post-sesión e informe para el entrenador ----------
function registrosPrevios(e, antesDe, n = 2) {
  const out = [];
  for (const f of Object.keys(S.logs).filter(x => x < antesDe).sort().reverse()) {
    const ses = sesionDe(f); if (!ses) continue;
    for (const it of ses.items) if (it.e === e && !it.ligera && !it.descarga) {
      const li = peekItem(f, it.id);
      const reales = (li && li.sets || []).slice(0, it.s).map((v, k) => (li.est || [])[k] ? null : v);
      if (reales.some(v => v != null)) { out.push({ f, sets: reales, kg: li.kg || null }); break; }
    }
    if (out.length >= n) break;
  }
  return out;
}
function datosRevision(f) {
  const ses = sesionDe(f), recs = recordsDe(f), dia = S.logs[f] || {};
  const items = [];
  for (const it of ses.items) {
    const ex = EJ[it.e]; if (!it.r || ['info', 'intervalos', 'cardio'].includes(ex.tipo)) continue;
    const li = peekItem(f, it.id) || {};
    const [p1, p2] = registrosPrevios(it.e, f, 2);
    const r = recs.find(x => x.e === it.e);
    items.push({ e: it.e, id: it.id, n: ex.n, s: it.s, r: it.r, sets: li.sets || [], est: li.est || [], rir: li.rir || [], kg: li.kg || null, tiempo: ex.tipo === 'tiempo', peso: !!ex.peso, st: li.st,
      prev: p1 || null, prev2: p2 || null, record: r ? (r.tipo === 'volumen' ? `${num(r.valor)} kg·reps` : `${r.valor}${r.tipo === 'tiempo' ? ' s' : ' reps'}`) : null, nota: li.nota || '' });
  }
  const textos = [
    { origen: 'cómo llegaba', txt: dia.disp && dia.disp.sensacion },
    { origen: 'notas del día', txt: dia.nota },
    { origen: 'cómo terminé', txt: dia.sensacionFin }
  ];
  const rev = revisarSesion(items, { pct: pctDia(f), disp: dia.disp, textos });
  // En un día ligero las repeticiones bajan a propósito: no se progresa ni se regresa
  for (const a of rev.ejercicios) {
    const it = ses.items.find(x => x.id === a.id);
    if (it && (it.ligera || it.descarga) && !a.dolor) { a.decision = 'mantener'; a.motivo = 'Día reducido: menos series y repeticiones a propósito. No cambia el plan.'; }
  }
  if (ses.items.some(x => x.ligera || x.descarga)) { rev.necesidades = []; if (!(dia.disp && dia.disp.dolor) && !rev.señales.dolor && !rev.señales.alarma) rev.foco = 'Día reducido hecho. En la próxima sesión normal vuelve a tus series y repeticiones.'; }
  return { ses, items, rev };
}
function seccionRevision(f) {
  const { rev } = datosRevision(f);
  const lista = (t, arr, cls) => arr.length ? `<h4>${t}</h4><ul class="${cls}">${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  return `<section class="tarjeta revision"><h3>🧠 Revisión de la sesión</h3>
    <div class="foco"><small>Foco para la próxima sesión</small><b>${esc(rev.foco)}</b></div>
    ${lista('💪 Puntos fuertes', rev.fuertes, 'fuertes')}${lista('🎯 Necesidades', rev.necesidades, 'necesidades')}${lista('⚠️ A revisar', rev.alertas, 'alertas')}
    <h4>Decisión por ejercicio</h4><ul class="decisiones">${rev.ejercicios.map(a => `<li><b>${esc(a.n)}</b> · <span class="dec dec-${a.decision.split(' ')[0]}">${esc(a.decision)}</span><br><small>${esc(a.motivo)}</small></li>`).join('')}</ul>
    <p class="ayuda">Reglas de la guía de revisión: una sesión suelta no cambia el plan salvo por dolor; los cambios de estructura se deciden con la tendencia de 2-3 sesiones y el check-in del domingo.</p></section>`;
}
function aplicarAjustes(f) {
  const dia = S.logs[f]; if (!dia || dia.ajustado) return [];
  const { ses, rev } = datosRevision(f), hechos = [];
  S.reemplazos = S.reemplazos || {}; S.cambios = S.cambios || [];
  for (const a of rev.ejercicios) {
    const it = ses.items.find(i => i.id === a.id); if (!it || it.descarga || it.ligera || a.dolor) continue;
    const esc = escalonDe(it.e); let nuevo = null;
    if (a.decision === 'progresar (variante)' && esc.sig) nuevo = esc.sig.e;
    else if (a.decision === 'regresar' && !EJ[it.e].peso && esc.ant) nuevo = esc.ant.e;
    if (!nuevo || nuevo === it.e || (EJ[nuevo].barra && addDays(f, 1) < PLAN.barra)) continue;
    if (ses.items.some(i => i.e === nuevo)) continue; // ya está en la sesión: se progresa con repeticiones o pausa
    const desde = addDays(f, 1);
    S.reemplazos[it.planE] = { e: nuevo, desde };
    const c = { fecha: f, clave: it.planE, antes: it.e, despues: nuevo, desde, motivo: a.motivo, revisar: addDays(f, 14) };
    S.cambios.push(c); hechos.push(c);
  }
  dia.ajustado = true;
  return hechos;
}
// ---------- Envío automático al entrenador (buzón: PR en el repo privado) ----------
const CONF_KEY = 'workout-entrenador';
function confEntrenador() { try { return JSON.parse(localStorage.getItem(CONF_KEY)) || null; } catch (e) { return null; } }
async function publicarEnBuzon(texto, keepalive = false) {
  const c = confEntrenador(); if (!c || !c.token || !c.repo || !c.pr) throw new Error('sin configurar');
  const r = await fetch(`https://api.github.com/repos/${c.repo}/issues/${c.pr}/comments`, {
    method: 'POST', keepalive,
    headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: texto.slice(0, 60000) })
  });
  if (!r.ok) throw new Error('GitHub respondió ' + r.status);
}
function encolarEnvio(clave) { S.porEnviar = S.porEnviar || {}; S.enviados = S.enviados || {}; if (!S.enviados[clave]) S.porEnviar[clave] = true; }
let enviando = false;
async function intentarEnvios(keepalive = false, forzar = null) {
  if (enviando || !S || !confEntrenador()) return;
  S.porEnviar = S.porEnviar || {}; S.enviados = S.enviados || {};
  // check-in semanal: el domingo anterior a hoy, si hubo entrenos esa semana
  const hoy = hoyStr(), d = parse(hoy), dom = addDays(hoy, -((d.getDay() + 7) % 7 || 7));
  if (dom >= PLAN.inicio && !S.enviados['sem-' + dom] && [...Array(7).keys()].some(i => S.logs[addDays(dom, -i)])) S.porEnviar['sem-' + dom] = true;
  enviando = true;
  try {
    for (const clave of Object.keys(S.porEnviar)) {
      const [tipo, f] = [clave.slice(0, 3), clave.slice(4)];
      if (clave !== forzar && tipo === 'ses' && ruta[0] === 'fin' && ruta[1] === f && document.visibilityState === 'visible' && !keepalive) continue; // aún en el resumen
      const texto = tipo === 'ses' ? informeSesion(f) : informeSemana(f);
      try {
        await publicarEnBuzon(`<!-- workout:${clave} -->\n${texto}`, keepalive);
        delete S.porEnviar[clave]; S.enviados[clave] = new Date().toISOString(); guardar();
        if (!keepalive) toast(tipo === 'ses' ? '📨 Informe enviado al entrenador' : '📨 Check-in semanal enviado');
      } catch (e) { S.ultimoErrorEnvio = String(e.message || e); guardar(); break; }
    }
  } finally { enviando = false; }
}
window.addEventListener('hashchange', () => intentarEnvios());
// ---------- Copia automática en el repositorio privado (rama «copias») ----------
const COPIA_KEY = 'workout-copia-gh', COPIA_RUTA = 'datos/workout-copia.json', COPIA_RAMA = 'copias';
const copiaEstado = () => { try { return JSON.parse(localStorage.getItem(COPIA_KEY)) || {}; } catch (e) { return {}; } };
function huella(txt) { let h = 5381; for (let i = 0; i < txt.length; i++) h = ((h << 5) + h + txt.charCodeAt(i)) | 0; return txt.length + ':' + h; }
let subiendo = false, ultimoIntentoCopia = 0;
async function subirCopia(urgente = false) {
  const c = confEntrenador(); if (!c || S.ajustes.copiaAuto === false || subiendo) return;
  if (!urgente && Date.now() - ultimoIntentoCopia < 60000) return;
  const datos = { ...S }; delete datos.ultimaCopia; delete datos.ultimoErrorEnvio; delete datos.ultimoErrorCopia;
  const cuerpo = JSON.stringify({ app: 'workout', version: 1, exportado: new Date().toISOString(), datos }, null, 1);
  const h = huella(JSON.stringify(datos)), est = copiaEstado();
  if (est.huella === h) return;
  subiendo = true; ultimoIntentoCopia = Date.now();
  const api = `https://api.github.com/repos/${c.repo}/contents/${COPIA_RUTA}`;
  const cab = { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' };
  const enviar = sha => fetch(api, { method: 'PUT', headers: cab, keepalive: urgente && cuerpo.length < 45000,
    body: JSON.stringify({ message: `Copia automática ${fechaLarga(hoyStr())}`, branch: COPIA_RAMA, content: btoa(unescape(encodeURIComponent(cuerpo))), ...(sha ? { sha } : {}) }) });
  try {
    let r = await enviar(est.sha);
    if (r.status === 409 || r.status === 422) { // sha desconocido o desactualizado: pedirlo y reintentar
      const g = await fetch(`${api}?ref=${COPIA_RAMA}`, { headers: cab });
      r = await enviar(g.ok ? (await g.json()).sha : undefined);
    }
    if (!r.ok) throw new Error('GitHub respondió ' + r.status + (r.status === 403 || r.status === 404 ? ' (¿falta el permiso «Contents: Read and write»?)' : ''));
    const j = await r.json();
    localStorage.setItem(COPIA_KEY, JSON.stringify({ huella: h, sha: j.content && j.content.sha, fecha: new Date().toISOString() }));
    S.ultimaCopia = new Date().toISOString(); S.ultimoErrorCopia = null; guardar();
  } catch (e) { S.ultimoErrorCopia = String(e.message || e); guardar(); }
  finally { subiendo = false; }
}
// ---------- Plan del entrenador: se descarga del repositorio privado ----------
let ultimaLecturaPlan = 0;
async function cargarPlanEntrenador(forzar = false) {
  const c = confEntrenador(); if (!c) return;
  if (!forzar && Date.now() - ultimaLecturaPlan < 10 * 60000) return;
  ultimaLecturaPlan = Date.now();
  try {
    const r = await fetch(`https://api.github.com/repos/${c.repo}/contents/datos/plan-entrenador.json?ref=main&t=${Date.now()}`,
      { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github.raw' }, cache: 'no-store' });
    if (!r.ok) return;
    const pe = await r.json();
    const antes = S.planEntrenador && S.planEntrenador.actualizado;
    if (pe && pe.actualizado && pe.actualizado !== antes) {
      S.planEntrenador = pe; guardar();
      toast('📋 Tu entrenador actualizó el plan'); render();
    }
  } catch (e) { /* sin conexión: se usa el último plan descargado */ }
}
window.addEventListener('online', () => { intentarEnvios(); subirCopia(true); cargarPlanEntrenador(true); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') cargarPlanEntrenador(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { intentarEnvios(true); subirCopia(true); } else { intentarEnvios(); subirCopia(); }
});
window.addEventListener('hashchange', () => subirCopia());

function finalizarSesion(f, irAResumen = true) {
  const dia = S.logs[f] = S.logs[f] || { items: {}, nota: '' };
  if (!dia.inicio) dia.inicio = Date.now();
  if (!dia.fin) dia.fin = Date.now();
  const aj = aplicarAjustes(f);
  encolarEnvio('ses-' + f);
  setTimeout(() => subirCopia(true), 1500);
  if (parse(f).getDay() === 0) encolarEnvio('sem-' + f);
  guardar(); pararTimer();
  if (aj.length) setTimeout(() => toast(`🔧 Plan reajustado: ${aj.map(c => EJ[c.despues].n).join(', ')}`), 400);
  if (irAResumen) ir(`#/fin/${f}`);
}
function deshacerCambio(i) {
  const c = S.cambios[i]; if (!c || c.deshecho) return;
  c.deshecho = true;
  const r = S.reemplazos[c.clave];
  if (r && r.e === c.despues) {
    const previo = S.cambios.filter(x => x.clave === c.clave && !x.deshecho && x !== c).pop();
    if (previo) S.reemplazos[c.clave] = { e: previo.despues, desde: previo.desde }; else delete S.reemplazos[c.clave];
  }
}
function seccionCambios() {
  const lista = (S.cambios || []).map((c, i) => ({ c, i })).reverse();
  return `<section class="tarjeta"><h3>🔧 Registro de cambios del plan (${lista.filter(o => !o.c.deshecho).length})</h3>
    ${lista.length ? `<ul class="hist">${lista.slice(0, 20).map(({ c, i }) => `<li><span class="${c.deshecho ? 'tachado' : ''}">${esc(fechaCorta(c.fecha))} · ${esc(EJ[c.antes].n)} → <b>${esc(EJ[c.despues].n)}</b><br><small>${esc(c.motivo)} Revisar: ${esc(fechaCorta(c.revisar))}.</small></span>${c.deshecho ? '<small>deshecho</small>' : `<button class="chip" data-accion="deshacer-cambio" data-i="${i}">Deshacer</button>`}</li>`).join('')}</ul>` :
    '<p class="ayuda">Aún no hay cambios. Al terminar cada sesión, la revisión decide si toca subir o bajar de variante y lo aplica aquí.</p>'}</section>`;
}
function semanaNum(f) { return Math.floor(diasEntre(PLAN.inicio, f) / 7) + 1; }
function informeSesion(f) {
  const { ses, items, rev } = datosRevision(f), dia = S.logs[f] || {}, d = dia.disp;
  const min = dia.inicio ? Math.max(1, Math.round(((dia.ultimaSerie || dia.fin || Date.now()) - dia.inicio) / 60000) + (dia.ultimaSerie ? 2 : 0)) : null;
  const L = [`# Sesión ${f} · ${ses.n} · semana ${semanaNum(f)}${ses.fase ? ' · fase ' + ses.fase.n : ''} · app ${APP_VERSION}`];
  L.push(`Disposición: ${d ? `${d.semaforo} (Hooper ${d.suma}/28: sueño ${d.sueno}, estrés ${d.estres}, fatiga ${d.fatiga}, agujetas ${d.agujetas}${d.horas ? `; ${d.horas} h` : ''})${d.dolor ? ` · DOLOR ${d.dolorZona || ''} ${d.dolorInt ?? ''}/10` : ''}${d.enfermo ? ' · ENFERMO' : ''}` : 'sin registrar'}`);
  L.push(`Completado: ${pctDia(f) ?? 0} % · Duración: ${min != null ? min + ' min' : '—'} · sRPE: ${dia.srpe ?? '—'}${dia.srpe != null && min ? ` (carga ${dia.srpe * min})` : ''}`);
  L.push('', '## Ejercicios (series · reserva · kg · anterior) — * = estimado, marcado como hecho sin escribir repeticiones');
  for (const x of items) {
    const est = (S.logs[f].items[x.id] || {}).est || [];
    const vals = x.sets.slice(0, x.s).map((v, k) => v == null ? '–' : v + (est[k] ? '*' : '')).join('/');
    const rir = x.rir.slice(0, x.s).map(RIR_TXT).join('/');
    L.push(`- ${x.n} [${x.s}×${x.r[0]}-${x.r[1]}${x.tiempo ? ' s' : ''}]: ${vals || 'sin datos'}${x.st === 'no' ? ' (NO HECHO)' : ''} · RIR ${rir || '–'}${x.kg ? ` · ${x.kg} kg` : ''} · antes: ${x.prev ? x.prev.sets.map(v => v ?? '–').join('/') + (x.prev.kg ? ` @${x.prev.kg} kg` : '') + ` (${x.prev.f})` : '—'}${x.nota ? ` · nota: ${x.nota}` : ''}`);
  }
  L.push('', '## Revisión automática', `Foco: ${rev.foco}`);
  if (rev.fuertes.length) L.push('Puntos fuertes:', ...rev.fuertes.map(x => '- ' + x));
  if (rev.necesidades.length) L.push('Necesidades:', ...rev.necesidades.map(x => '- ' + x));
  if (rev.alertas.length) L.push('A revisar:', ...rev.alertas.map(x => '- ' + x));
  L.push('Decisiones:', ...rev.ejercicios.map(a => `- ${a.n}: ${a.decision} — ${a.motivo}`));
  if (S.planEntrenador) L.push('', `Plan del entrenador vigente: ${S.planEntrenador.actualizado}`);
  if (d && d.sensacion) L.push('', `Cómo llegaba: ${d.sensacion}`);
  if (dia.sensacionFin) L.push(`Cómo terminé: ${dia.sensacionFin}`);
  if (dia.nota) L.push(`Notas del día: ${dia.nota}`);
  const aj = (S.cambios || []).filter(c => c.fecha === f);
  if (aj.length) L.push('', 'Ajustes automáticos aplicados al plan:', ...aj.map(c => `- ${EJ[c.antes].n} → ${EJ[c.despues].n} (desde ${c.desde}): ${c.motivo}`));
  return L.join('\n');
}
function informeSemana(domingo) {
  const lunes = semanaDe(domingo), L = [`# Check-in semanal · semana ${semanaNum(lunes)} (${lunes} → ${domingo}) · app ${APP_VERSION}`];
  let hechas = 0; const disp = [];
  for (let i = 0; i < 6; i++) { const f = addDays(lunes, i); if ((pctDia(f) || 0) >= 80) hechas++; if (S.logs[f] && S.logs[f].disp) disp.push(S.logs[f].disp); }
  const horas = disp.filter(d => d.horas).map(d => Number(d.horas));
  L.push(`Adherencia: ${hechas}/6 sesiones (≥80 %) · Racha: ${infoRacha(domingo).actual} semanas`);
  L.push(`Disposición media: ${disp.length ? num(disp.reduce((a, d) => a + d.suma, 0) / disp.length) : '—'}/28 · amarillo/rojo: ${disp.filter(d => d.semaforo === 'amarillo').length}/${disp.filter(d => d.semaforo === 'rojo').length} · sueño medio: ${horas.length ? num(horas.reduce((a, v) => a + v, 0) / horas.length) + ' h' : '—'}`);
  const pesos = mediaMovil(S.medidas.filter(m => m.peso != null).map(m => ({ x: m.d, y: m.peso })), 7).filter(p => p.x <= domingo);
  const cint = S.medidas.filter(m => m.cintura != null && m.d <= domingo).sort((a, b) => a.d < b.d ? -1 : 1);
  L.push(`Peso (media 7 días): ${pesos.length ? num(pesos[pesos.length - 1].y) + ' kg' : '—'} · Cintura: ${cint.length ? num(cint[cint.length - 1].cintura) + ' cm' : '—'}`);
  const hace7 = pesos.filter(p => p.x <= addDays(domingo, -7)).pop(), ahora = pesos[pesos.length - 1];
  if (hace7 && ahora) {
    const dif = ahora.y - hace7.y;
    L.push(`Cambio de peso en la semana: ${dif > 0 ? '+' : ''}${num(dif, 2)} kg${dif < -0.5 ? ' · ALERTA: baja más de 0,5 kg/semana → comer más (a los 17 años no conviene un déficit grande)' : ''}`);
  }
  const tests = S.pruebas.filter(r => r.d >= lunes && r.d <= domingo);
  if (tests.length) L.push(`Tests: ${tests.map(r => `${r.k} ${r.v}`).join(' · ')}`);
  const recs = calcularRecords(entradas()).lista.filter(r => r.f >= lunes && r.f <= domingo);
  L.push(`Récords: ${recs.length ? recs.map(r => `${EJ[r.e].n} ${r.valor}`).join(', ') : 'ninguno'}`);
  const desc = sugerirDescarga();
  L.push(`Regla de descarga: ${desc.si ? 'SE DISPARA' + (desc.bajan.length ? ' (bajan: ' + desc.bajan.map(e => EJ[e].n).join(', ') + ')' : '') : 'no'}`);
  for (let i = 0; i < 6; i++) { const f = addDays(lunes, i); if (S.logs[f] && Object.keys(S.logs[f].items || {}).length) L.push('', informeSesion(f).replace(/^# /, '### ')); }
  return L.join('\n');
}
async function compartirTexto(txt, titulo) {
  if (navigator.share) { try { await navigator.share({ title: titulo, text: txt }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(txt); toast('📋 Informe copiado: pégalo en el chat'); } catch (e) { prompt('Copia el informe:', txt); }
}

function resumenSemanal(domingo) {
  const lunes = semanaDe(domingo);
  let hechas = 0, plan = 0, reps = 0;
  for (let i = 0; i < 6; i++) {
    const f = addDays(lunes, i); plan++; if ((pctDia(f) || 0) >= 80) hechas++;
    for (const li of Object.values((S.logs[f] || {}).items || {})) for (const v of li.sets || []) if (v != null) reps += v;
  }
  const recs = calcularRecords(entradas()).lista.filter(r => r.f >= lunes && r.f <= domingo);
  const pesos = mediaMovil(S.medidas.filter(m => m.peso != null).map(m => ({ x: m.d, y: m.peso })), 7).filter(p => p.x <= domingo);
  return `<section class="tarjeta azul semana"><h3>Resumen de la semana</h3><div class="kpis">
    <div><b>${hechas}/${plan}</b><small>sesiones</small></div><div><b>${reps}</b><small>repeticiones</small></div><div><b>${recs.length}</b><small>récords</small></div>
    <div><b>${pesos.length ? num(pesos[pesos.length - 1].y) : '—'}</b><small>peso medio</small></div></div>
    ${recs.length ? `<p>🏆 ${recs.slice(0, 4).map(r => esc(EJ[r.e].n)).join(', ')}</p>` : ''}
    <button class="btn sec ancho" data-accion="informe-semana" data-f="${domingo}">📨 Enviar check-in semanal al entrenador</button></section>`;
}

// ---------- Vista: Ejercicio ----------
function ultimoRegistro(e, antesDe) {
  const fechas = Object.keys(S.logs).filter(f => f < antesDe).sort().reverse();
  for (const f of fechas) {
    const ses = sesionDe(f); if (!ses) continue;
    for (const it of ses.items) if (it.e === e && !it.ligera && !it.descarga) {
      const li = peekItem(f, it.id);
      if (li && li.sets && li.sets.some((v, k) => v != null && !(li.est || [])[k])) return { f, it, li: { ...li, sets: li.sets.map((v, k) => (li.est || [])[k] ? null : v) } };
    }
  }
  return null;
}

function kgPorDefecto(f, it) {
  // última mochila usada en cualquier ejercicio con peso (o 8 kg, la de partida)
  for (const x of Object.keys(S.logs).filter(d => d <= f).sort().reverse()) for (const li of Object.values(S.logs[x].items || {})) if (li.kg != null) return li.kg;
  return 8;
}
// En día ligero o descarga: series y repeticiones exactas de hoy
function objetivoReducido(fecha, it) {
  if (!(it.ligera || it.descarga)) return null;
  const sug = sugerenciaDe(fecha, it); if (!sug) return null;
  const ex = EJ[it.e], u = ex.tipo === 'tiempo' ? ' s' : ' reps';
  const nums = sug.reps.every(v => v === sug.reps[0]) ? `${it.s} × ${sug.reps[0]}` : sug.reps.join(' · ');
  return `Hoy: ${nums}${u}${ex.lado ? ' por lado' : ''}${it.d ? ` · ${it.d} s` : ''}`;
}
function escalonDe(e) {
  const base = Object.prototype.hasOwnProperty.call(EQUIV, e) ? EQUIV[e] : e;
  if (!base) return {};
  for (const [k, L] of Object.entries(ESCALERAS)) {
    const i = L.pasos.indexOf(base);
    if (i >= 0) {
      const v = j => ({ e: L.pasos[j], n: EJ[L.pasos[j]].n });
      return { esc: k, i, base, ant: i > 0 ? v(i - 1) : null, sig: i < L.pasos.length - 1 ? v(i + 1) : null };
    }
  }
  return {};
}
function sugerenciaDe(fecha, it) {
  const ex = EJ[it.e];
  if (!it.r || ['info', 'intervalos', 'cardio'].includes(ex.tipo)) return null;
  return sugerir(it, ex, ultimoRegistro(it.e, fecha), escalonDe(it.e), it.ligera ? 'ligera' : !!it.descarga);
}

function vistaEjercicio(fecha, id) {
  const ses = sesionDe(fecha); if (!ses) return vistaHoy(fecha);
  const idx = ses.items.findIndex(x => x.id === id); if (idx < 0) return vistaHoy(fecha);
  const it = ses.items[idx], ex = EJ[it.e], li = peekItem(fecha, it.id) || { done: 0, sets: [] };
  const prev = ses.items[idx - 1], next = ses.items[idx + 1];
  const A = `data-f="${fecha}" data-id="${it.id}"`;
  let h = `<header class="cab"><button class="ico" data-ir="#/hoy/${fecha}" aria-label="Volver">‹</button>
    <div class="cab-c"><h1 class="h1-ej">${esc(ex.n)}</h1><p>${esc(ses.n)} · ${esc(fechaCorta(fecha))}</p></div><span class="ico-vacio"></span></header>`;

  if (ex.img) {
    h += `<figure class="foto"><img src="${imgSrc(ex, 'gif')}" alt="${esc(ex.n)}: animación" width="180" height="180">
      <figcaption>${esc(CREDITO_IMAGENES.aviso.split(' — ')[0])} — <a href="${CREDITO_IMAGENES.url}" target="_blank" rel="noopener">gymvisual.com</a>${ex.alt ? ' · <b>animación aproximada</b>' : ''}</figcaption></figure>`;
  }
  h += etiquetasMusculos(ex);
  const contableEj = !['info', 'intervalos', 'cardio'].includes(ex.tipo);
  const ult = contableEj ? ultimoRegistro(it.e, fecha) : null;
  if (contableEj && !ult && !S.vistas[it.e]) {
    h += `<section class="tarjeta primera"><h3>👀 Primera vez con esta variante</h3><p>${esc(ex.cue)}</p>
      <ul><li>Empieza por el mínimo del rango y prioriza la técnica.</li><li>Baja en 2-3 s y para si algo duele en una articulación.</li>
      <li>Si puedes, que un adulto mire tu técnica las primeras veces, o grábate y compárate con la ilustración.</li></ul>
      <button class="btn" data-accion="visto" data-e="${it.e}">Entendido</button></section>`;
  }

  if (ex.tipo === 'intervalos') {
    h += `<section class="tarjeta"><p>${esc(ex.cue)}</p><div id="intervalos" data-fecha="${fecha}" data-id="${it.id}"></div></section>`;
  } else if (ex.tipo === 'info') {
    const pasos = ex.pasos || [], marc = li.pasos || [];
    h += `<section class="tarjeta"><p>${esc(ex.cue)}</p><ul class="pasos">${pasos.map((p, i) => `<li><label class="paso"><input type="checkbox" data-accion="paso" ${A} data-i="${i}" ${marc[i] ? 'checked' : ''}> ${esc(p)}</label></li>`).join('')}</ul>
      <button class="btn" data-accion="timer" data-seg="420" data-et="Calentamiento">▶ Temporizador 7 min</button></section>`;
  } else if (ex.tipo === 'cardio') {
    h += `<section class="tarjeta"><p>${esc(ex.cue)}</p><button class="btn" data-accion="timer" data-seg="1500" data-et="Caminata">▶ Temporizador 25 min</button></section>`;
  } else {
    const done = li.st === 'hecho' ? it.s : Math.min(li.done || 0, it.s);
    const sug = sugerenciaDe(fecha, it);
    const u = ex.tipo === 'tiempo' ? 's' : 'reps';
    h += `<section class="tres">
      ${anillo(1, (it.ligera || it.descarga) && sug ? String(sug.reps[Math.min(done, it.s - 1)]) : repsTxt(it).replace(' s', ''), (ex.tipo === 'tiempo' ? 'segundos' : 'reps') + (ex.lado ? ' / lado' : ''), { color: 'var(--azul)' })}
      <button class="anillo-btn" data-accion="descanso" data-seg="${it.d || 60}" aria-label="Iniciar o pausar descanso">${anillo(1, mmss(it.d || 60), 'descanso', { id: 'anillo-descanso', color: 'var(--acento)' }).replace('id="anillo-descanso"', `id="anillo-descanso" data-seg="${it.d || 60}"`)}</button>
      ${anillo(done / it.s, `${done}/${it.s}`, 'series', { color: 'var(--verde)' })}
    </section>
    <div class="fila-btn"><button class="btn sec" data-accion="descanso-reset">↺ Reiniciar descanso</button></div>`;
    if (sug) {
      h += `<section class="tarjeta sug sug-${sug.tipo}"><small>Sugerencia de hoy</small><h3>${esc(sug.titulo)}</h3>
        <details><summary>¿Por qué?</summary><p>${esc(sug.motivo)}</p><p class="ayuda">Regla: al completar el máximo en todas las series con 1-2 en reserva → +1 repetición por serie, +1 kg en la mochila (volviendo al mínimo) o la siguiente variante.</p></details>
        ${done < it.s ? `<button class="btn sec" data-accion="aplicar-sug" ${A}>Usar estos valores</button>` : ''}</section>`;
    }
    h += `<section class="tarjeta"><h3>Series · ${ex.tipo === 'tiempo' ? 'segundos' : 'repeticiones'} logradas</h3>`;
    (li.cal || []).forEach((v, k) => {
      h += `<div class="serie cal"><div class="serie-n"><span>Calent. ${k + 1}</span><small>no cuenta</small></div>
        <input type="number" inputmode="numeric" min="0" data-campo="cal" ${A} data-k="${k}" value="${v ?? ''}" placeholder="${Math.ceil(it.r[0] / 2)}">
        <button class="mini no" data-accion="cal-quitar" ${A} data-k="${k}" aria-label="Quitar">✕</button></div>`;
    });
    if (done === 0) h += `<button class="chip" data-accion="cal-add" ${A}>＋ Serie de calentamiento</button>`;
    if (ex.peso) h += `<label class="kg">Peso de la mochila <input type="number" inputmode="decimal" step="0.5" min="0" data-campo="kg" ${A} value="${li.kg ?? (sug && sug.kg != null ? sug.kg : kgPorDefecto(fecha, it))}" placeholder="8"> kg</label>`;
    if (done > 0 && Array.from({ length: done }, (_, k) => (li.rir || [])[k]).some(x => x == null)) h += `<div class="rir todas"><span>Reserva de todas las series sin marcar:</span>${[[0, '0 (fallo)'], [1, '1-2'], [3, '3+']].map(([val, t]) => `<button class="chip" data-accion="rir-todas" ${A} data-v="${val}">${t}</button>`).join('')}</div>`;
    const prevSets = ult ? ult.li.sets : [];
    for (let k = 0; k < it.s; k++) {
      const v = (li.sets || [])[k];
      const hecha = k < (li.done || 0) || li.st === 'hecho';
      const propuesto = v ?? (sug ? sug.reps[k] : null);
      const ant = prevSets[k];
      h += `<div class="serie ${hecha ? 'ok' : ''}">
        <div class="serie-n"><span>Serie ${k + 1}</span><small>${ant != null ? `Anterior: ${ant}` : 'Anterior: –'}</small></div>
        <div class="stepper"><button class="mini" data-accion="paso-rep" ${A} data-k="${k}" data-d="-1" aria-label="Menos">−</button>
        <input type="number" inputmode="numeric" min="0" class="${v == null ? 'sug-val' : ''}" data-campo="set" ${A} data-k="${k}" value="${propuesto ?? ''}" placeholder="${it.r[1]}">
        <button class="mini" data-accion="paso-rep" ${A} data-k="${k}" data-d="1" aria-label="Más">+</button></div>
        ${ex.tipo === 'tiempo' ? `<button class="mini" data-accion="aguante" ${A} data-k="${k}" data-seg="${propuesto || it.r[1]}" aria-label="Cronómetro">⏱</button>` : ''}
        <button class="mini si ${hecha ? 'act' : ''}" data-accion="serie" ${A} data-k="${k}" aria-label="Serie ${k + 1} hecha">✓</button></div>`;
      if (k > 0 && !hecha && (li.sets || [])[k - 1] != null && (li.sets || [])[k - 1] !== propuesto) {
        h += `<button class="chip igual" data-accion="igual" ${A} data-k="${k}">＝ Igual que la serie ${k} (${li.sets[k - 1]})</button>`;
      }
      if (hecha && v != null && (li.rir || [])[k] == null) {
        h += `<div class="rir"><span>Serie ${k + 1}: ¿cuántas más podías hacer?</span>
          ${[[0, '0 (fallo)'], [1, '1-2'], [3, '3+']].map(([val, t]) => `<button class="chip" data-accion="rir" ${A} data-k="${k}" data-v="${val}">${t}</button>`).join('')}</div>`;
      }
    }
    h += `<p class="ayuda">Al marcar ✓ empieza el descanso (${it.d ? it.d + ' s' : 'sin descanso en el circuito'}). Deja 1-2 repeticiones en reserva y baja en 2-3 s.</p>
      <p class="aviso-dolor">⚠️ Dolor agudo o en una articulación ≠ agujetas → para. <a href="#/perfil">Cuándo parar</a></p></section>`;
    h += seccionEscalera(fecha, it, ses);
    h += historialEjercicio(it.e, fecha);
    if (done < it.s && li.st !== 'hecho') {
      const k = li.done || 0, val = (li.sets || [])[k] ?? (sug ? sug.reps[k] : it.r[1]);
      h += `<div class="accion-fija" data-accion="serie" ${A} data-k="${k}" role="button" aria-label="Serie ${k + 1} hecha">
        <span>✓ Serie ${k + 1} hecha · <b class="af-val">${val}</b> ${u}</span><input type="checkbox" switch class="haptic-in" tabindex="-1" aria-hidden="true"></div>`;
    }
  }
  h += `<section class="tarjeta"><h3>Cómo hacerlo</h3><p>${esc(ex.cue)}</p>${it.nota ? `<p class="nota">${esc(it.nota)}</p>` : ''}
    <label>Nota<input type="text" data-campo="nota-item" ${A} value="${esc(li.nota || '')}" placeholder="Ej.: la derecha llega a 10"></label></section>`;
  h += `<div class="fila-btn">
    <button class="btn ${li.st === 'hecho' ? 'act' : ''}" data-accion="st" ${A} data-st="hecho">✓ Hecho</button>
    <button class="btn sec ${li.st === 'no' ? 'act-no' : ''}" data-accion="st" ${A} data-st="no">✕ No hecho</button></div>
    <div class="fila-btn nav-ej">${prev ? `<button class="btn sec" data-ir="#/ej/${fecha}/${prev.id}">‹ Anterior</button>` : '<span></span>'}
    ${next ? `<button class="btn" data-ir="#/ej/${fecha}/${next.id}">Siguiente ›</button>` : `<button class="btn" data-accion="terminar" data-f="${fecha}">Terminar sesión</button>`}</div>`;
  return h;
}
function seccionEscalera(fecha, it, ses) {
  const info = escalonDe(it.orig || it.e);
  if (!info.esc) return '';
  const L = ESCALERAS[info.esc], conBarra = fecha >= PLAN.barra;
  const actual = EQUIV[it.e] !== undefined ? EQUIV[it.e] : it.e;
  const opciones = L.pasos.filter(e => e !== it.e && (conBarra || !EJ[e].barra));
  return `<section class="tarjeta"><h3>Escalera · ${esc(L.n)}</h3>
    <ol class="escalera">${L.pasos.map(e => `<li class="${e === actual ? 'aqui' : ''} ${EJ[e].barra && !conBarra ? 'off' : ''}">${esc(EJ[e].n)}${e === actual ? ' <b>← hoy</b>' : ''}</li>`).join('')}</ol>
    <p class="ayuda">${esc(L.criterio)}</p>
    ${it.orig ? `<button class="btn sec" data-accion="sust-quitar" data-f="${fecha}" data-id="${it.id}">↩ Volver al del plan (${esc(EJ[it.orig].n)})</button>` :
    `<label>Sustituir solo hoy<select data-accion-change="sustituir" data-f="${fecha}" data-id="${it.id}"><option value="">— Elegir variante —</option>
      ${opciones.map(e => `<option value="${e}">${esc(EJ[e].n)}</option>`).join('')}</select></label>`}</section>`;
}
function historialEjercicio(e, fecha) {
  const lista = entradas().filter(en => en.e === e && en.f <= fecha).reverse().slice(0, 8);
  if (!lista.length) return '';
  return `<details class="tarjeta"><summary>📜 Historial de este ejercicio (${lista.length})</summary><ul class="hist">
    ${lista.map(en => `<li><span>${esc(fechaCorta(en.f))}</span><span>${en.sets.join(' · ')}${en.tiempo ? ' s' : ''}${en.kg ? ` · ${num(en.kg)} kg` : ''}</span></li>`).join('')}</ul></details>`;
}

// ---------- Vista: Calendario ----------
function vistaCalendario(mes) {
  mes = mes || hoyStr().slice(0, 7);
  const [y, m] = mes.split('-').map(Number);
  const primero = new Date(y, m - 1, 1), dias = new Date(y, m, 0).getDate();
  const offset = (primero.getDay() + 6) % 7;
  const ant = ymd(new Date(y, m - 2, 1)).slice(0, 7), sig = ymd(new Date(y, m, 1)).slice(0, 7);
  let h = `<header class="cab"><button class="ico" data-ir="#/cal/${ant}" aria-label="Mes anterior">‹</button>
    <div class="cab-c"><h1>Calendario</h1><p>${MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1)} ${y}</p></div>
    <button class="ico" data-ir="#/cal/${sig}" aria-label="Mes siguiente">›</button></header>`;
  h += chipRacha();
  h += `<div class="cal"><div class="cal-sem">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<b>${d}</b>`).join('')}</div><div class="cal-grid">`;
  for (let i = 0; i < offset; i++) h += '<div></div>';
  const hoy = hoyStr();
  let hechos = 0, programados = 0;
  for (let d = 1; d <= dias; d++) {
    const f = `${y}-${pad(m)}-${pad(d)}`, ses = sesionDe(f), p = pctDia(f);
    const fase = faseDe(f);
    let cls = 'dia';
    if (f === hoy) cls += ' hoy';
    if (p === 100) cls += ' c100'; else if (p > 0) cls += ' cpar'; else if (ses && f < hoy && ses.key !== 'DE') cls += ' perdido';
    if (ses && ses.key !== 'DE' && f <= hoy) { programados++; if (p === 100) hechos++; }
    h += `<button class="${cls}" data-ir="#/hoy/${f}" ${fase ? `style="--fc:${fase.color}"` : ''}>
      <span class="n">${d}</span>${ses ? `<span class="s s-${ses.key}">${ses.corto}</span>` : ''}
      ${p != null ? `<span class="p">${p}%</span><span class="pb"><i style="width:${p}%"></i></span>` : ''}</button>`;
  }
  h += '</div></div>';
  h += `<section class="tarjeta"><h3>Leyenda</h3><div class="ley">
    <span><b class="s s-TA">TA</b> Torso A</span><span><b class="s s-TB">TB</b> Torso B</span><span><b class="s s-PA">PA</b> Piernas + abdomen</span>
    <span><b class="s s-CC">CC</b> Circuito</span><span><b class="s s-DE">DE</b> Descanso</span></div>
    <div class="ley">${PLAN.fases.map(f => `<span><i class="fdot" style="background:${f.color}"></i>${f.n}: ${fechaCorta(f.desde)} – ${fechaCorta(f.hasta)}</span>`).join('')}</div>
    ${programados ? `<p>Este mes: <b>${hechos}</b> de ${programados} sesiones completas al 100 % hasta hoy.</p>` : ''}</section>`;
  return h;
}

// ---------- Vista: Progreso ----------
function seriesEjercicio(e) {
  const pts = [], kgs = [];
  for (const f of Object.keys(S.logs).sort()) {
    const ses = sesionDe(f); if (!ses) continue;
    let max = null, kg = null, tot = 0;
    for (const it of ses.items) if (it.e === e) {
      const li = peekItem(f, it.id); if (!li) continue;
      for (const v of li.sets || []) if (v != null) { max = Math.max(max ?? 0, v); tot += v; }
      if (li.kg != null) kg = Math.max(kg ?? 0, li.kg);
    }
    if (max != null) pts.push({ x: f, y: max, extra: `total ${tot}` });
    if (kg != null) kgs.push({ x: f, y: kg });
  }
  return { pts, kgs };
}
function vistaProgreso(sel) {
  const ejs = Object.keys(EJ).filter(k => !['info', 'intervalos', 'cardio'].includes(EJ[k].tipo));
  const conDatos = ejs.filter(k => seriesEjercicio(k).pts.length || seriesEjercicio(k).kgs.length);
  sel = sel && EJ[sel] ? sel : (conDatos[0] || 'flex_neg3');
  const ex = EJ[sel], { pts, kgs } = seriesEjercicio(sel);
  const quedan = diasEntre(hoyStr(), PLAN.fin);
  let h = `<header class="cab"><span class="ico-vacio"></span><div class="cab-c"><h1>Progreso</h1><p>${quedan > 0 ? `Quedan <b>${quedan} días</b> hasta el 11 feb` : quedan === 0 ? '¡Hoy es el día de la meta!' : 'Plan terminado el 11 feb'}</p></div><span class="ico-vacio"></span></header>`;
  const prox = PLAN.tests.find(t => t >= hoyStr());
  if (prox) h += `<div class="aviso">📏 Próximo test de máximos: <b>${esc(fechaLarga(prox))}</b></div>`;
  // Pruebas / metas
  h += `<section class="tarjeta"><h3>Metas</h3><div class="metas">`;
  for (const p of PLAN.pruebas.filter(p => p.meta)) {
    const regs = S.pruebas.filter(r => r.k === p.k).sort((a, b) => a.d < b.d ? -1 : 1);
    const act = regs.length ? regs[regs.length - 1].v : p.ini;
    const frac = Math.max(0, Math.min(1, (act - p.ini) / (p.meta - p.ini)));
    h += `<div class="meta-it">${anillo(act / p.meta, `${num(act)}`, `de ${p.metaTxt || p.meta} ${p.u}`, { color: 'var(--acento)' })}<span>${esc(p.n)}</span><small>Inicio ${esc(p.inicio)} · ${Math.round(frac * 100)} % del camino</small></div>`;
  }
  h += `</div></section>`;
  h += `<section class="tarjeta"><h3>Registrar prueba</h3><form class="form-fila" data-form="prueba">
    <select name="k">${PLAN.pruebas.map(p => `<option value="${p.k}">${esc(p.n)} (${p.u})</option>`).join('')}</select>
    <input name="v" type="number" inputmode="decimal" step="1" min="0" placeholder="Valor" required>
    <input name="d" type="date" value="${hoyStr()}" required><button class="btn">Guardar</button></form>`;
  const pk = ruta[2] && PLAN.pruebas.find(p => p.k === ruta[2]) ? ruta[2] : 'flexiones';
  const pp = PLAN.pruebas.find(p => p.k === pk);
  h += `<div class="chips">${PLAN.pruebas.map(p => `<button class="chip ${p.k === pk ? 'act' : ''}" data-ir="#/prog/${sel}/${p.k}">${esc(p.n.split(' ')[0])}</button>`).join('')}</div>`;
  h += grafica(S.pruebas.filter(r => r.k === pk).map(r => ({ x: r.d, y: r.v, extra: r.txt })), { unidad: pp.u, meta: pp.meta, metaTxt: pp.metaTxt, titulo: pp.n,
    proyeccion: pp.meta ? [{ x: PLAN.inicio, y: pp.ini }, { x: PLAN.fin, y: pp.meta }] : null });
  if (pp.meta) h += `<p class="ayuda">Línea discontinua = ritmo para llegar a la meta. Meta ideal: ${pp.metaTxt || pp.meta} ${pp.u} · buen resultado: ${pp.buenoTxt || pp.bueno} ${pp.u}.</p>`;
  h += historial(S.pruebas.map((r, i) => ({ r, i })).filter(o => o.r.k === pk), o => `${fechaCorta(o.r.d)} · ${o.r.txt || num(o.r.v)} ${pp.u}`, 'prueba');
  h += `</section>`;

  // Por ejercicio
  h += `<section class="tarjeta"><h3>Por ejercicio</h3><select class="sel-ej" data-accion-change="sel-ej">
    ${ejs.map(k => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(EJ[k].n)}${conDatos.includes(k) ? ' •' : ''}</option>`).join('')}</select>
    <h4>Mejor serie (${ex.tipo === 'tiempo' ? 'segundos' : 'repeticiones'})</h4>${grafica(pts, { unidad: ex.tipo === 'tiempo' ? 's' : 'reps', titulo: 'repeticiones' })}
    ${ex.peso ? `<h4>Peso de la mochila (kg)</h4>${grafica(kgs, { unidad: 'kg', titulo: 'peso' })}` : ''}
    ${pts.length ? `<ul class="hist">${pts.slice().reverse().map(p => `<li>${fechaCorta(p.x)} · mejor ${p.y} · ${p.extra}</li>`).join('')}</ul>` : ''}</section>`;

  // Volumen semanal por músculo
  const niv = volumenSemanal();
  const orden = Object.entries(niv).sort((a, b) => b[1] - a[1]);
  const maxV = Math.max(1, ...orden.map(o => o[1]));
  h += `<section class="tarjeta"><h3>Volumen de los últimos 7 días</h3>
    ${orden.length ? `<div class="barras">${orden.map(([g, v]) => `<div class="barra"><span>${GRUPOS[g]}</span><div class="bv"><i style="width:${Math.round(100 * v / maxV)}%"></i></div><b>${num(v)}</b></div>`).join('')}</div>
    <p class="ayuda">Series por grupo muscular (los músculos secundarios cuentan la mitad).</p>` : '<p class="ayuda">Aún sin series esta semana.</p>'}</section>`;
  h += `<button class="btn sec ancho" data-ir="#/final">🏁 Resumen del plan (antes y después)</button>`;

  h += seccionCambios();

  // Récords
  const recs = calcularRecords(entradas()).lista.slice().reverse();
  h += `<section class="tarjeta"><h3>🏆 Récords (${recs.length})</h3>${recs.length ? `<ul class="hist">${recs.slice(0, 15).map(r => `<li><span>${esc(fechaCorta(r.f))} · ${esc(EJ[r.e].n)}</span><b>${r.tipo === 'volumen' ? `${num(r.valor)} kg·reps` : r.valor + (r.tipo === 'tiempo' ? ' s' : '')}</b></li>`).join('')}</ul>` : '<p class="ayuda">Aparecerán cuando superes una marca anterior.</p>'}</section>`;

  // Peso y cintura
  h += `<section class="tarjeta"><h3>Peso corporal y cintura</h3><form class="form-fila" data-form="medida">
    <input name="peso" type="number" inputmode="decimal" step="0.05" min="20" placeholder="Peso kg">
    <input name="cintura" type="number" inputmode="decimal" step="0.5" min="30" placeholder="Cintura cm">
    <input name="d" type="date" value="${hoyStr()}" required><button class="btn">Guardar</button></form>
    <p class="ayuda">Pésate 2-3 veces por semana, en ayunas. Cintura cada 2 semanas, a la altura del ombligo y relajado. Peso estable con menos cintura y más repeticiones también es progreso.</p>
    <h4>Peso (kg)</h4>${grafica(S.medidas.filter(m => m.peso != null).map(m => ({ x: m.d, y: m.peso })), { unidad: 'kg', titulo: 'peso', tendencia: true })}
    <h4>Cintura (cm)</h4>${grafica(S.medidas.filter(m => m.cintura != null).map(m => ({ x: m.d, y: m.cintura })), { unidad: 'cm', titulo: 'cintura' })}
    ${historial(S.medidas.map((r, i) => ({ r, i })), o => `${fechaCorta(o.r.d)} · ${o.r.peso != null ? num(o.r.peso, 2) + ' kg' : '—'} · ${o.r.cintura != null ? num(o.r.cintura) + ' cm' : 'cintura —'}`, 'medida')}</section>`;
  return h;
}
function historial(lista, txt, tipo) {
  if (!lista.length) return '';
  const ord = lista.slice().sort((a, b) => a.r.d < b.r.d ? 1 : -1);
  return `<details class="hist-d"><summary>Historial (${ord.length})</summary><ul class="hist">${ord.map(o => `<li><span>${esc(txt(o))}</span><button class="mini no" data-accion="borrar" data-tipo="${tipo}" data-i="${o.i}" aria-label="Borrar">✕</button></li>`).join('')}</ul></details>`;
}

// ---------- Vista: Perfil ----------
function calculos(p) {
  const r = {};
  const h = p.altura / 100;
  r.imc = p.peso && h ? p.peso / (h * h) : null;
  r.imcCat = r.imc == null ? '' : r.imc < 18.5 ? 'Bajo peso' : r.imc < 25 ? 'Normal' : r.imc < 30 ? 'Sobrepeso' : 'Obesidad';
  if (p.cintura && p.cuello && p.altura && p.cintura > p.cuello) {
    r.grasa = p.sexo === 'm' && p.cadera
      ? 495 / (1.29579 - 0.35004 * Math.log10(p.cintura + p.cadera - p.cuello) + 0.221 * Math.log10(p.altura)) - 450
      : 495 / (1.0324 - 0.19077 * Math.log10(p.cintura - p.cuello) + 0.15456 * Math.log10(p.altura)) - 450;
    r.magra = p.peso * (1 - r.grasa / 100);
  }
  r.mifflin = p.peso && p.altura && p.edad ? 10 * p.peso + 6.25 * p.altura - 5 * p.edad + (p.sexo === 'm' ? -161 : 5) : null;
  r.basal = p.basalManual ? Number(p.basalManual) : r.mifflin;
  r.mant = r.basal ? r.basal * (p.actividad || 1.55) : null;
  r.menor = p.edad < 18;
  return r;
}
function vistaPerfil() {
  const p = S.perfil, c = calculos(p);
  const r10 = v => Math.round(v / 10) * 10;
  const campo = (k, lbl, tipo = 'number', extra = '') => `<label>${lbl}<input type="${tipo}" inputmode="decimal" data-perfil="${k}" value="${p[k] ?? ''}" ${extra}></label>`;
  let h = `<header class="cab"><span class="ico-vacio"></span><div class="cab-c"><h1>Perfil</h1><p>Datos y cálculos</p></div><span class="ico-vacio"></span></header>`;
  h += `<section class="tarjeta"><h3>Mis datos</h3><div class="form-grid">
    <label>Sexo<select data-perfil="sexo"><option value="h" ${p.sexo === 'h' ? 'selected' : ''}>Hombre</option><option value="m" ${p.sexo === 'm' ? 'selected' : ''}>Mujer</option></select></label>
    ${campo('edad', 'Edad (años)', 'number', 'step="1"')}${campo('altura', 'Altura (cm)', 'number', 'step="0.5"')}
    ${campo('peso', 'Peso (kg)', 'number', 'step="0.05"')}${campo('cuello', 'Cuello (cm)', 'number', 'step="0.5"')}
    ${campo('cintura', 'Cintura (cm)', 'number', 'step="0.5" placeholder="Sin medir"')}
    ${p.sexo === 'm' ? campo('cadera', 'Cadera (cm)', 'number', 'step="0.5"') : ''}
    ${campo('basalManual', 'Mi gasto basal (kcal)', 'number', 'step="1" placeholder="Vacío = Mifflin"')}
    <label>Actividad<select data-perfil="actividad">
      ${[[1.375, 'Ligera (1-3 días)'], [1.55, 'Moderada (6 días, 45-60 min)'], [1.725, 'Alta (+ trabajo físico/deporte)']].map(([v, t]) => `<option value="${v}" ${Number(p.actividad) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  </div></section>`;
  h += `<section class="calc">
    <div class="tarjeta azul kpi"><small>IMC</small><b>${num(c.imc)}</b><span>${c.imcCat}</span></div>
    <div class="tarjeta azul kpi"><small>% grasa (US Navy)</small><b>${c.grasa != null ? num(c.grasa) + ' %' : '—'}</b><span>${c.grasa != null ? 'Masa magra ' + num(c.magra) + ' kg' : 'Mide tu cintura'}</span></div>
    <div class="tarjeta azul kpi"><small>Gasto basal</small><b>${c.basal ? Math.round(c.basal) : '—'}</b><span>${p.basalManual ? 'el tuyo' + (c.mifflin ? ' · Mifflin ' + Math.round(c.mifflin) : '') : (c.basal ? 'Mifflin-St Jeor' : 'Completa tus datos')}</span></div>
    <div class="tarjeta azul kpi"><small>Mantenimiento</small><b>${c.mant ? r10(c.mant) : '—'}</b><span>kcal/día · solo referencia</span></div>
  </section>`;
  h += `<section class="tarjeta"><h3>Cómo se calcula</h3><ul>
    <li><b>IMC</b> = peso / altura². ${c.menor ? 'Antes de los 18 años lo correcto es mirarlo en percentiles por edad; los cortes de adulto son solo una referencia.' : ''}</li>
    <li><b>% grasa</b> (US Navy, hombre) = 495 / (1,0324 − 0,19077·log₁₀(cintura − cuello) + 0,15456·log₁₀(altura)) − 450.</li>
    <li><b>Gasto basal</b>: usa el que escribas; si lo dejas vacío, Mifflin-St Jeor (10·peso + 6,25·altura − 5·edad + 5).</li>
    <li><b>Mantenimiento</b> = basal × factor de actividad.</li>
    <li><b>Mantenimiento</b> es solo una referencia de lo que gastas al día. Por ahora la app no incluye objetivos de comida ni de calorías.</li></ul>
    <p class="ayuda">Son estimaciones pensadas para adultos (IMC, % grasa y gasto basal); a tu edad tómalas como orientación.</p></section>
  <section class="tarjeta seguridad"><h3>🛑 Cuándo parar y pedir ayuda</h3><ul>${SEGURIDAD.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`;
  h += `<section class="tarjeta"><h3>Ajustes y datos</h3>
    <div class="fila-btn">${enDescarga(hoyStr()) ? '<button class="btn sec" data-accion="descarga-fin">🧘 Terminar semana de descarga</button>' : '<button class="btn sec" data-accion="descarga-on">🧘 Activar semana de descarga (7 días)</button>'}</div>
    <label class="ajuste"><input type="checkbox" data-ajuste="voz" ${S.ajustes.voz ? 'checked' : ''}> Avisos de voz (3, 2, 1… y «a por la siguiente serie»)</label>
    <label class="ajuste"><input type="checkbox" data-ajuste="ggt" ${S.ajustes.ggt ? 'checked' : ''}> Modo «grease the groove» para dominadas</label>
    <div class="fila-btn ics"><input type="time" id="hora-ics" value="${S.ajustes.horaIcs || '17:00'}"><button class="btn sec" data-accion="ics">📅 Añadir entrenos al Calendario</button></div>
    <p class="ayuda">Crea un evento por día hasta el 11 feb con aviso 10 min antes. En el iPhone, abre el archivo y pulsa «Añadir todo».</p>
    <div class="fila-btn"><button class="btn sec" data-accion="csv">⬇️ Exportar CSV (hoja de cálculo)</button></div>
    <div class="fila-btn"><button class="btn sec" data-accion="tema">${S.tema === 'oscuro' ? '☀️ Fondo claro' : '🌙 Fondo negro'}</button></div>
    <div class="fila-btn"><button class="btn" data-accion="exportar">⬇️ Exportar mis datos</button>
    <label class="btn sec">⬆️ Importar<input type="file" accept="application/json,.json" data-accion-change="importar" hidden></label></div>
    <p class="ayuda">Guardado en ${DB.modo} · última copia: ${S.ultimaCopia ? esc(fechaCorta(S.ultimaCopia.slice(0, 10))) : 'nunca'}. Todo se guarda solo en este teléfono. Exporta de vez en cuando una copia (se guarda en Archivos) por si borras Safari o cambias de móvil.</p>
    <div class="fila-btn"><button class="btn sec peligro" data-accion="reset">Borrar todo y recargar el plan</button></div></section>`;
  const conf = confEntrenador();
  h += `<section class="tarjeta"><h3>🤖 Entrenador automático</h3>
    <p class="ayuda">Al terminar cada sesión (y los domingos), la app publica tu informe en el buzón privado de tu repositorio Workout y Claude lo revisa al momento. El token se guarda solo en este teléfono y no entra en las copias de seguridad.</p>
    ${conf ? `<p>Estado: <b>conectado</b> a ${esc(conf.repo)} #${conf.pr}${S.ultimoErrorEnvio ? ` · <span class="nota">último error: ${esc(S.ultimoErrorEnvio)}</span>` : ''}${Object.keys(S.porEnviar || {}).length ? ` · pendientes: ${Object.keys(S.porEnviar).length}` : ''}</p>` : ''}
    <label>Token de GitHub (fine-grained)<input id="gh-token" type="password" autocomplete="off" placeholder="${conf ? '•••••• (guardado)' : 'github_pat_…'}"></label>
    <div class="form-fila"><label>Repositorio<input id="gh-repo" type="text" value="${esc(conf ? conf.repo : 'rasafari21-tech/Workout')}"></label><label>Buzón (PR nº)<input id="gh-pr" type="number" value="${conf ? conf.pr : 1}"></label></div>
    <div class="fila-btn"><button class="btn" data-accion="conf-guardar">Guardar y probar</button>${conf ? '<button class="btn sec" data-accion="conf-borrar">Quitar</button>' : ''}</div>
    ${conf ? `<label class="ajuste"><input type="checkbox" data-ajuste="copiaAuto" ${S.ajustes.copiaAuto !== false ? 'checked' : ''}> Copia automática de mis datos en el repositorio privado (rama «copias»)</label>
    <p class="ayuda">${copiaEstado().fecha ? `Última copia subida: ${esc(new Date(copiaEstado().fecha).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}.` : 'Aún no se ha subido ninguna copia.'}${S.ultimoErrorCopia ? ` <span class="nota">Error: ${esc(S.ultimoErrorCopia)}</span>` : ''} Se sube sola al terminar cada sesión, al salir de la app y al cambiar de pantalla (máximo una vez por minuto), solo si algo cambió.</p>
    <div class="fila-btn"><button class="btn sec" data-accion="copia-ya">☁️ Subir copia ahora</button></div>` : ''}</section>`;
  h += `<div class="fila-btn"><button class="btn sec" data-accion="forzar-act">🔄 Forzar actualización (no borra tus datos)</button></div>
    <p class="ayuda version">Versión de la app: ${APP_VERSION}</p>`;
  h += `<section class="tarjeta creditos"><h3>Créditos de imágenes</h3>
    <p>Animaciones e imágenes de ejercicios: <b>${esc(CREDITO_IMAGENES.aviso)}</b>. Son propiedad de Gym visual y se muestran a 180×180, tomadas del proyecto <a href="${CREDITO_IMAGENES.fuente}" target="_blank" rel="noopener">exercises-dataset</a>. Su uso se rige por los <a href="${CREDITO_IMAGENES.terminos}" target="_blank" rel="noopener">términos de Gym visual</a>.</p>
    <p>Algunas animaciones son aproximadas (no hay una exacta): flexiones pike, colgado de la barra, superman, plancha, sentadilla con mochila, elevaciones de rodillas colgado, hollow hold e intervalos. Se marcan como «animación aproximada».</p></section>`;
  return h;
}

// Se llama al completar una serie: detecta récords
function alMarcarSerie(f, it, li, k, val) {
  if (it.descarga) return;
  const m = calcularRecords(entradas({ f, id: it.id })).mejores[it.e];
  if (!m) return; // primera vez: no es récord
  const previasHoy = li.sets.slice(0, k).filter(v => v != null);
  const ref = { reps: Math.max(m.reps, ...previasHoy), volumen: m.volumen != null ? Math.max(m.volumen, ...previasHoy.map(v => v * (li.kg || 0))) : null };
  const r = esRecord(val, li.kg, ref);
  if (r) {
    const ex = EJ[it.e], u = ex.tipo === 'tiempo' ? 's' : 'reps';
    setTimeout(() => toast(r.tipo === 'volumen' ? `🏆 ¡Récord! ${val} × ${num(li.kg)} kg en ${ex.n}` : `🏆 ¡Nuevo récord! ${val} ${u} en ${ex.n} (antes ${r.antes})`), 50);
    pitido(2, 1320);
  }
}

// ---------- Resumen final del plan ----------
function vistaFinal() {
  const hasta = hoyStr() < PLAN.fin ? hoyStr() : PLAN.fin;
  let sesiones = 0, reps = 0;
  for (const f of Object.keys(S.logs)) {
    if (f > hasta) continue;
    const ses = sesionDe(f); if (!ses || ses.key === 'DE') continue;
    if ((pctDia(f) || 0) >= 80) sesiones++;
    for (const li of Object.values(S.logs[f].items || {})) for (const v of li.sets || []) if (v != null) reps += v;
  }
  const recs = calcularRecords(entradas()).lista.length, racha = infoRacha(hasta);
  const pesos = mediaMovil(S.medidas.filter(m => m.peso != null).map(m => ({ x: m.d, y: m.peso })), 7);
  const cint = S.medidas.filter(m => m.cintura != null).sort((a, b) => a.d < b.d ? -1 : 1);
  let h = `<header class="cab"><button class="ico" data-ir="#/prog" aria-label="Volver">‹</button><div class="cab-c"><h1>Resumen del plan</h1><p>14 dic 2026 → 11 feb 2027${hoyStr() < PLAN.fin ? ' (hasta hoy)' : ''}</p></div><span class="ico-vacio"></span></header>`;
  h += `<section class="tarjeta azul"><div class="kpis"><div><b>${sesiones}</b><small>sesiones completas</small></div><div><b>${reps}</b><small>repeticiones</small></div>
    <div><b>${recs}</b><small>récords</small></div><div><b>${racha.mejor}</b><small>mejor racha (semanas)</small></div></div></section>`;
  h += `<section class="tarjeta"><h3>Antes y después</h3><table class="tabla"><tr><th></th><th>Inicio</th><th>Ahora</th><th>Meta</th></tr>
    ${PLAN.pruebas.map(p => { const r = S.pruebas.filter(x => x.k === p.k).sort((a, b) => a.d < b.d ? -1 : 1); const ult = r.length ? r[r.length - 1].v : null;
      return `<tr><td>${esc(p.n)}</td><td>${esc(p.inicio)}</td><td><b>${ult != null ? num(ult) : '—'}</b></td><td>${p.meta ? esc(p.metaTxt || String(p.meta)) : '—'}</td></tr>`; }).join('')}
    <tr><td>Peso (media 7 días)</td><td>${pesos.length ? num(pesos[0].y) : '—'}</td><td><b>${pesos.length ? num(pesos[pesos.length - 1].y) : '—'}</b></td><td>—</td></tr>
    <tr><td>Cintura</td><td>${cint.length ? num(cint[0].cintura) : '—'}</td><td><b>${cint.length ? num(cint[cint.length - 1].cintura) : '—'}</b></td><td>—</td></tr></table></section>`;
  h += `<div class="fila-btn"><button class="btn" data-accion="csv">⬇️ Exportar CSV</button></div>`;
  return h;
}
function volumenSemanal(hasta = hoyStr()) {
  const niv = {}, desde = addDays(hasta, -6);
  for (const f of Object.keys(S.logs)) {
    if (f < desde || f > hasta) continue;
    const ses = sesionDe(f); if (!ses) continue;
    for (const it of ses.items) {
      const li = peekItem(f, it.id); if (!li || !contable(it)) continue;
      const n = li.st === 'hecho' ? it.s : Math.min(li.done || 0, it.s); if (!n) continue;
      const ex = EJ[it.e];
      for (const g of ex.g || []) niv[g] = (niv[g] || 0) + n;
      for (const g of ex.g2 || []) niv[g] = (niv[g] || 0) + n * 0.5;
    }
  }
  return niv;
}
function icsEntrenos(hora = '17:00') {
  const [hh, mm] = hora.split(':').map(Number);
  const dt = (f, h, m) => `${f.replace(/-/g, '')}T${pad(h)}${pad(m)}00`;
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Workout//ES', 'CALSCALE:GREGORIAN'];
  for (let f = hoyStr() > PLAN.inicio ? hoyStr() : PLAN.inicio; f <= PLAN.fin; f = addDays(f, 1)) {
    const ses = sesionDe(f); if (!ses || ses.key === 'DE') continue;
    const dur = 60, fin = hh * 60 + mm + dur;
    L.push('BEGIN:VEVENT', `UID:workout-${f}@local`, `DTSTAMP:${dt(hoyStr(), 0, 0)}`, `DTSTART:${dt(f, hh, mm)}`, `DTEND:${dt(f, Math.floor(fin / 60), fin % 60)}`,
      `SUMMARY:Entreno: ${ses.n}`, 'DESCRIPTION:Abre la app Workout para ver la sesión.',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Entreno', 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}
function csvDatos() {
  const filas = [['fecha', 'sesion', 'ejercicio', 'serie', 'valor', 'unidad', 'kg', 'reserva']];
  for (const f of Object.keys(S.logs).sort()) {
    const ses = sesionDe(f); if (!ses) continue;
    for (const it of ses.items) {
      const li = peekItem(f, it.id); if (!li || !li.sets) continue;
      li.sets.slice(0, it.s).forEach((v, k) => { if (v != null) filas.push([f, ses.n, EJ[it.e].n, k + 1, v, EJ[it.e].tipo === 'tiempo' ? 's' : 'reps', li.kg ?? '', (li.rir || [])[k] ?? '']); });
    }
  }
  return filas.map(r => r.map(c => /[",;\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n');
}
async function compartirArchivo(contenido, nombre, tipo) {
  const file = new File([contenido], nombre, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ---------- Vista: Resumen de sesión ----------
function datosResumen(f) {
  const ses = sesionDe(f), dia = S.logs[f] || {};
  let series = 0, reps = 0;
  for (const it of ses.items) { const li = peekItem(f, it.id); if (!li || !contable(it)) continue; series += Math.min(li.done || 0, it.s); for (const v of (li.sets || []).slice(0, it.s)) if (v != null) reps += v; }
  const min = dia.inicio ? Math.max(1, Math.round(((dia.ultimaSerie || dia.fin || Date.now()) - dia.inicio) / 60000) + (dia.ultimaSerie ? 2 : 0)) : null;
  const n = Object.keys(S.logs).filter(x => x <= f && sesionDe(x) && sesionDe(x).key !== 'DE' && (pctDia(x) || 0) > 0).length;
  return { ses, series, reps, min, n, pct: pctDia(f) || 0, recs: recordsDe(f), racha: infoRacha(f) };
}
function vistaResumen(f) {
  const d = datosResumen(f);
  let h = `<header class="cab"><button class="ico" data-ir="#/hoy/${f}" aria-label="Volver">‹</button><div class="cab-c"><h1>¡Sesión terminada!</h1><p>${esc(d.ses.n)} · ${esc(fechaLarga(f))}</p></div><span class="ico-vacio"></span></header>`;
  h += `<section class="tarjeta azul resumen-fin">${anillo(d.pct / 100, d.pct + '%', 'completado')}
    <div class="kpis"><div><b>${d.min != null ? d.min + ' min' : '—'}</b><small>duración</small></div><div><b>${d.series}</b><small>series</small></div>
    <div><b>${d.reps}</b><small>repeticiones</small></div><div><b>nº ${d.n}</b><small>sesión</small></div></div></section>`;
  h += `<section class="tarjeta"><h3>🏆 Récords de hoy</h3>${d.recs.length ? `<ul>${d.recs.map(r => `<li>${esc(EJ[r.e].n)}: <b>${r.tipo === 'volumen' ? `${num(r.valor)} kg·reps` : r.valor + (r.tipo === 'tiempo' ? ' s' : ' reps')}</b> (antes ${num(r.antes)})</li>`).join('')}</ul>` : '<p class="ayuda">Hoy no hubo récords. La constancia también cuenta.</p>'}</section>`;
  const dia = S.logs[f] || {};
  h += `<section class="tarjeta"><h3>¿Qué tan dura fue la sesión?</h3><p class="ayuda">0 = nada · 5 = dura · 10 = máximo posible (sRPE). Sirve para vigilar la carga semana a semana.</p>
    <div class="srpe">${[...Array(11).keys()].map(n => `<button class="chip ${dia.srpe === n ? 'act' : ''}" data-accion="srpe" data-f="${f}" data-v="${n}">${n}</button>`).join('')}</div></section>`;
  h += `<section class="tarjeta"><h3>¿Cómo terminaste?</h3><textarea data-campo="sensacion-fin" data-f="${f}" rows="2" placeholder="Ej.: muy bien, aunque la última serie de dominadas costó mucho">${esc(dia.sensacionFin || '')}</textarea>
    <p class="ayuda">Lo que escribas aquí, en «¿Cómo llegas hoy?» y en las notas entra en la revisión.</p></section>`;
  h += seccionRevision(f);
  const aj = (S.cambios || []).filter(c => c.fecha === f && !c.deshecho);
  if (aj.length) h += `<section class="tarjeta ajustes"><h3>🔧 Plan reajustado</h3><ul>${aj.map(c => `<li><b>${esc(EJ[c.antes].n)} → ${esc(EJ[c.despues].n)}</b> desde el ${esc(fechaCorta(c.desde))}<br><small>${esc(c.motivo)}</small></li>`).join('')}</ul></section>`;
  const conf = confEntrenador(), env = (S.enviados || {})['ses-' + f];
  h += conf ? `<div class="aviso envio">${env ? `📨 Informe enviado al entrenador (${esc(new Date(env).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }))}). Si cambias algo, toca «Reenviar».` : '📨 El informe se enviará automáticamente al salir de esta pantalla (con lo que escribas aquí).'}
      <button class="chip" data-accion="informe" data-f="${f}">${env ? 'Reenviar' : 'Enviar ya'}</button></div>`
    : `<button class="btn ancho" data-accion="informe" data-f="${f}">📨 Enviar informe al entrenador</button>
    <p class="ayuda">Activa el envío automático en Perfil → «Entrenador automático», o comparte el informe y pégalo en el chat.</p>`;
  h += chipRacha();
  h += `<div class="fila-btn"><button class="btn" data-accion="compartir" data-f="${f}">📤 Compartir imagen</button><button class="btn sec" data-ir="#/hoy/${f}">Volver</button></div>`;
  return h;
}
async function compartirResumen(f) {
  const d = datosResumen(f), c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 1350);
  gr.addColorStop(0, '#18305c'); gr.addColorStop(1, '#0f1f3d'); g.fillStyle = gr; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = '#ff5a36'; g.font = 'bold 60px -apple-system, sans-serif'; g.fillText('WORKOUT', 80, 140);
  g.fillStyle = '#fff'; g.font = 'bold 84px -apple-system, sans-serif'; g.fillText(d.ses.n, 80, 280);
  g.fillStyle = '#c7d2e5'; g.font = '44px -apple-system, sans-serif'; g.fillText(fechaLarga(f), 80, 350);
  const kp = [[d.min != null ? d.min + ' min' : '—', 'duración'], [String(d.series), 'series'], [String(d.reps), 'repeticiones'], [d.pct + '%', 'completado']];
  kp.forEach(([v, l], i) => { const x = 80 + (i % 2) * 480, y = 520 + Math.floor(i / 2) * 230; g.fillStyle = '#fff'; g.font = 'bold 110px -apple-system, sans-serif'; g.fillText(v, x, y); g.fillStyle = '#c7d2e5'; g.font = '40px -apple-system, sans-serif'; g.fillText(l, x, y + 60); });
  g.fillStyle = '#ffb199'; g.font = 'bold 48px -apple-system, sans-serif';
  g.fillText(d.recs.length ? `🏆 ${d.recs.length} ${d.recs.length === 1 ? 'récord' : 'récords'}` : `Sesión nº ${d.n}`, 80, 1060);
  if (d.racha.actual) { g.fillStyle = '#fff'; g.font = '44px -apple-system, sans-serif'; g.fillText(`🔥 Racha: ${d.racha.actual} semanas`, 80, 1140); }
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const file = new File([blob], `sesion-${f}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ---------- Eventos ----------
function setTema() {
  document.documentElement.dataset.tema = S.tema;
  document.querySelector('meta[name=theme-color]').setAttribute('content', S.tema === 'oscuro' ? '#000000' : '#f2f4f8');
}

document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-ir],[data-accion],.hit');
  if (!t) return;
  if (t.classList.contains('hit')) {
    const caja = t.closest('.graf-caja'); caja.querySelector('.tip').textContent = t.dataset.tip;
    caja.querySelectorAll('.hit.sel').forEach(x => x.classList.remove('sel')); t.classList.add('sel');
    return;
  }
  if (t.dataset.ir) { ev.preventDefault(); ir(t.dataset.ir); return; }
  const a = t.dataset.accion, f = t.dataset.f, id = t.dataset.id;
  if (a === 'st') {
    const li = logItem(f, id), ses = sesionDe(f), it = ses.items.find(x => x.id === id);
    li.st = li.st === t.dataset.st ? null : t.dataset.st;
    if (li.st === 'hecho' && it.s && it.r) {
      // Guardar lo que se ve en pantalla (valores sugeridos incluidos) y completar series vacías con la sugerencia (marcadas como estimadas)
      const sug = sugerenciaDe(f, it); li.sets = li.sets || []; li.est = li.est || [];
      for (let k = 0; k < it.s; k++) {
        if (li.sets[k] != null) continue;
        const inp = document.querySelector(`input[data-campo=set][data-id="${id}"][data-k="${k}"]`);
        if (inp && inp.value !== '') li.sets[k] = Number(inp.value);
        else if (sug) { li.sets[k] = sug.reps[k]; li.est[k] = true; }
      }
      const kgInp = document.querySelector(`input[data-campo=kg][data-id="${id}"]`);
      if (EJ[it.e].peso && li.kg == null) li.kg = kgInp && kgInp.value !== '' ? Number(kgInp.value) : kgPorDefecto(f, it);
    }
    if (li.st === 'hecho' && it.s) li.done = Math.max(li.done || 0, it.s);
    if (li.st === 'no') li.done = 0;
    guardar();
    if (pctDia(f) === 100 && !(S.logs[f] && S.logs[f].fin)) { toast('🎉 ¡Sesión completada al 100 %!'); finalizarSesion(f); return; }
    render();
  } else if (a === 'serie') {
    audioOn();
    const li = logItem(f, id), ses = sesionDe(f), it = ses.items.find(x => x.id === id), k = Number(t.dataset.k);
    const inp = document.querySelector(`input[data-campo=set][data-k="${k}"]`);
    li.sets = li.sets || [];
    if (k < (li.done || 0)) { li.done = k; if (li.st === 'hecho') li.st = null; guardar(); render(); return; }
    const kgInp = document.querySelector('input[data-campo=kg]');
    if (kgInp && kgInp.value !== '' && li.kg == null) li.kg = Number(kgInp.value);
    const val = inp && inp.value !== '' ? Number(inp.value) : it.r[1];
    const dia = S.logs[f]; if (!dia.inicio) dia.inicio = Date.now(); dia.ultimaSerie = Date.now();
    li.sets[k] = val;
    li.done = k + 1;
    alMarcarSerie(f, it, li, k, val);
    const idx = ses.items.findIndex(x => x.id === id), sig = ses.items[idx + 1];
    if (li.done >= it.s) {
      li.st = 'hecho';
      if (it.d && ses.circuito) iniciarTimer(it.d, `Descanso · ${EJ[it.e].n}`);
      guardar();
      if (sig && !ses.circuito) { toast(`✅ Hecho. Siguiente: ${EJ[sig.e].n}`); setTimeout(() => { if (location.hash.includes(`/${id}`)) ir(`#/ej/${f}/${sig.id}`); }, 1600); }
      else toast('✅ Ejercicio completado');
    } else if (it.d) iniciarTimer(it.d, `Descanso · ${EJ[it.e].n}`);
    guardar();
    if (pctDia(f) === 100 && !S.logs[f].fin) { setTimeout(() => finalizarSesion(f), 1200); return render(); }
    render();
  } else if (a === 'paso-rep') {
    const inp = document.querySelector(`input[data-campo=set][data-k="${t.dataset.k}"]`);
    inp.value = Math.max(0, (Number(inp.value) || 0) + Number(t.dataset.d)); inp.classList.remove('sug-val');
    guardarCampo(inp);
    const af = document.querySelector(`.accion-fija[data-k="${t.dataset.k}"] .af-val`); if (af) af.textContent = inp.value;
  } else if (a === 'igual') {
    const li = logItem(f, id), k = Number(t.dataset.k);
    const inp = document.querySelector(`input[data-campo=set][data-k="${k}"]`);
    inp.value = li.sets[k - 1]; inp.classList.remove('sug-val'); guardarCampo(inp); render();
  } else if (a === 'vueltas') {
    const n = Number(t.dataset.n), ses = sesionDe(f), dia = S.logs[f] = S.logs[f] || { items: {}, nota: '' };
    if (n > 0 && !dia.inicio) dia.inicio = Date.now();
    for (const it of ses.items) {
      if (!contable(it) || EJ[it.e].tipo === 'intervalos') continue;
      const li = logItem(f, it.id), k = Math.min(n, it.s);
      const sug = sugerenciaDe(f, it);
      li.sets = Array.from({ length: k }, (_, i) => (li.sets || [])[i] != null && !(li.est || [])[i] ? li.sets[i] : ((it.ligera || it.descarga) && sug ? sug.reps[i] : it.r[1]));
      li.est = []; li.done = k; li.st = k >= it.s ? 'hecho' : (k === 0 ? null : null);
      if (EJ[it.e].peso && li.kg == null) li.kg = kgPorDefecto(f, it);
    }
    dia.ultimaSerie = Date.now();
    guardar(); render(); toast(`🔁 ${n} ${n === 1 ? 'vuelta registrada' : 'vueltas registradas'}`);
  } else if (a === 'rir-todas') {
    const li = logItem(f, id); li.rir = li.rir || [];
    for (let k = 0; k < (li.done || 0); k++) if (li.rir[k] == null) li.rir[k] = Number(t.dataset.v);
    guardar(); render();
  } else if (a === 'rir') {
    const li = logItem(f, id); li.rir = li.rir || []; li.rir[Number(t.dataset.k)] = Number(t.dataset.v);
    if (Number(t.dataset.v) === 0) toast('Anotado. Intenta dejar 1-2 en reserva en la próxima serie');
    guardar(); render();
  } else if (a === 'aplicar-sug') {
    const ses = sesionDe(f), it = ses.items.find(x => x.id === id), sug = sugerenciaDe(f, it), li = logItem(f, id);
    li.sets = li.sets || [];
    for (let k = li.done || 0; k < it.s; k++) li.sets[k] = sug.reps[k];
    if (sug.kg != null) li.kg = sug.kg;
    guardar(); render(); toast('Valores de la sugerencia aplicados');
  } else if (a === 'terminar') { finalizarSesion(f);
  } else if (a === 'deshacer-cambio') { if (confirm('¿Deshacer este ajuste del plan?')) { deshacerCambio(Number(t.dataset.i)); guardar(); render(); }
  } else if (a === 'compartir') { compartirResumen(f);
  } else if (a === 'srpe') { const dia = S.logs[f] = S.logs[f] || { items: {}, nota: '' }; dia.srpe = Number(t.dataset.v); guardar(); render();
  } else if (a === 'informe') {
    if (confEntrenador()) { if (S.enviados) delete S.enviados['ses-' + f]; encolarEnvio('ses-' + f); intentarEnvios(false, 'ses-' + f).then(render); }
    else compartirTexto(informeSesion(f), `Sesión ${f}`);
  } else if (a === 'conf-guardar') {
    const tok = document.getElementById('gh-token').value.trim(), repo = document.getElementById('gh-repo').value.trim(), pr = Number(document.getElementById('gh-pr').value);
    const prev = confEntrenador() || {};
    localStorage.setItem(CONF_KEY, JSON.stringify({ token: tok || prev.token, repo, pr }));
    publicarEnBuzon('✅ Prueba de conexión desde la app Workout.').then(() => { toast('✅ Conectado: los informes se enviarán solos'); S.ultimoErrorEnvio = null; guardar(); render(); intentarEnvios(); })
      .catch(e => { alert('No se pudo enviar: ' + e.message + '. Revisa el token (permiso «Pull requests: lectura y escritura» en el repositorio Workout).'); });
  } else if (a === 'forzar-act') {
    // Borra solo la caché de archivos de la app (los datos están en IndexedDB y no se tocan) y recarga
    toast('🔄 Actualizando…');
    (async () => {
      try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) { /* nada */ }
      try { if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch (e) { /* nada */ }
      location.replace(location.pathname + '?act=' + Date.now() + location.hash);
    })();
  } else if (a === 'copia-ya') {
    localStorage.setItem(COPIA_KEY, JSON.stringify({ ...copiaEstado(), huella: null }));
    subirCopia(true).then(() => { toast(S.ultimoErrorCopia ? '⚠️ ' + S.ultimoErrorCopia : '☁️ Copia subida a GitHub'); render(); });
  } else if (a === 'conf-borrar') {
    if (confirm('¿Quitar el envío automático y borrar el token de este teléfono?')) { localStorage.removeItem(CONF_KEY); render(); }
  } else if (a === 'informe-semana') { compartirTexto(informeSemana(f), `Check-in ${f}`);
  } else if (a === 'disp-editar') { render.editarDisp = f; render();
  } else if (a === 'cal-add') { const li = logItem(f, id); (li.cal = li.cal || []).push(null); guardar(); render();
  } else if (a === 'cal-quitar') { const li = logItem(f, id); li.cal.splice(Number(t.dataset.k), 1); guardar(); render();
  } else if (a === 'sust-quitar') { delete S.logs[f].sust[id]; guardar(); render(); toast('De vuelta al ejercicio del plan');
  } else if (a === 'descarga-on') {
    const hoy = hoyStr(); S.descargas = (S.descargas || []).concat({ desde: hoy, hasta: addDays(hoy, 6) }); guardar(); render(); toast('🧘 Semana de descarga activada');
  } else if (a === 'descarga-fin') {
    const hoy = hoyStr(); for (const d of S.descargas || []) if (hoy >= d.desde && hoy <= d.hasta) d.hasta = addDays(hoy, -1);
    S.descargas = (S.descargas || []).filter(d => d.desde <= d.hasta); guardar(); render();
  } else if (a === 'descarga-no') { S.descargaIgnorada = semanaDe(hoyStr()); guardar(); render();
  } else if (a === 'ggt') {
    S.ggt = S.ggt || {}; (S.ggt[hoyStr()] = S.ggt[hoyStr()] || []).push(Number(t.dataset.n)); guardar(); render(); toast('🧲 Serie anotada');
  } else if (a === 'ics') {
    const hora = document.getElementById('hora-ics').value || '17:00'; S.ajustes.horaIcs = hora; guardar();
    compartirArchivo(icsEntrenos(hora), 'entrenos-workout.ics', 'text/calendar');
  } else if (a === 'csv') {
    compartirArchivo('\ufeff' + csvDatos(), `workout-${hoyStr()}.csv`, 'text/csv');
  } else if (a === 'visto') {
    S.vistas[t.dataset.e] = true; guardar(); render();
  } else if (a === 'paso') {
    const li = logItem(f, id), ses = sesionDe(f), ex = EJ[ses.items.find(x => x.id === id).e];
    li.pasos = li.pasos || []; li.pasos[Number(t.dataset.i)] = t.checked;
    if ((ex.pasos || []).every((_, i) => li.pasos[i])) { li.st = 'hecho'; toast('🔥 Calentamiento hecho'); }
    guardar();
  } else if (a === 'aguante') {
    const seg = Number(t.dataset.seg), k = Number(t.dataset.k);
    iniciarTimer(seg, `${EJ[sesionDe(f).items.find(x => x.id === id).e].n} · serie ${k + 1}`, () => {
      const li = logItem(f, id); li.sets = li.sets || []; li.sets[k] = seg; guardar();
      if (ruta[0] === 'ej') render();
    });
    toast(`⏱ Aguanta ${seg} s`);
  } else if (a === 'descanso') {
    if (T.fin || T.pausa != null) pausarTimer(); else iniciarTimer(Number(t.dataset.seg), 'Descanso');
  } else if (a === 'descanso-reset' || a === 'timer-stop') {
    pararTimer();
  } else if (a === 'timer') {
    iniciarTimer(Number(t.dataset.seg), t.dataset.et);
  } else if (a === 'timer-pausa') {
    pausarTimer();
  } else if (a === 'iv-start') iniciarIntervalos();
  else if (a === 'iv-stop') pararIntervalos();
  else if (a === 'tema') { S.tema = S.tema === 'oscuro' ? 'claro' : 'oscuro'; guardar(); setTema(); if (ruta[0] === 'perfil') render(); }
  else if (a === 'exportar') exportar();
  else if (a === 'reset') {
    if (confirm('¿Borrar todos tus registros y volver al plan inicial? Exporta antes una copia si la quieres.')) { DB.borrar().then(cargar).then(() => { setTema(); render(); toast('Datos reiniciados'); }); }
  } else if (a === 'borrar') {
    if (!confirm('¿Borrar este registro?')) return;
    const arr = t.dataset.tipo === 'prueba' ? S.pruebas : S.medidas;
    arr.splice(Number(t.dataset.i), 1);
    if (t.dataset.tipo === 'medida') syncPeso();
    guardar(); render();
  }
});

function syncPeso() {
  const ult = S.medidas.filter(m => m.peso != null).sort((a, b) => a.d < b.d ? -1 : 1).pop();
  if (ult) S.perfil.peso = ult.peso;
  const uc = S.medidas.filter(m => m.cintura != null).sort((a, b) => a.d < b.d ? -1 : 1).pop();
  if (uc) S.perfil.cintura = uc.cintura;
}

document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.dataset.accionChange === 'sel-ej') { ir(`#/prog/${t.value}${ruta[2] ? '/' + ruta[2] : ''}`); return; }
  if (t.dataset.accionChange === 'importar') { importar(t.files[0]); return; }
  if (t.dataset.accionChange === 'sustituir') {
    if (!t.value) return;
    const dia = S.logs[t.dataset.f] = S.logs[t.dataset.f] || { items: {}, nota: '' };
    (dia.sust = dia.sust || {})[t.dataset.id] = t.value; guardar(); render(); toast(`Hoy: ${EJ[t.value].n}`); return;
  }
  if (t.dataset.ajuste) {
    S.ajustes[t.dataset.ajuste] = t.checked; guardar();
    if (t.dataset.ajuste === 'voz' && t.checked) { S.ajustes.voz = true; hablar('Avisos de voz activados'); }
    return;
  }
  if (t.dataset.perfil) {
    const k = t.dataset.perfil;
    let v = t.value;
    if (k !== 'sexo') v = v === '' ? null : Number(v);
    S.perfil[k] = v; guardar();
    if (k === 'peso' && v) S.medidas.push({ d: hoyStr(), peso: v, cintura: null });
    if (k === 'cintura' && v) S.medidas.push({ d: hoyStr(), peso: null, cintura: v });
    guardar(); render(); return;
  }
  guardarCampo(t);
  if (t.dataset.campo === 'sensacion-fin' && ruta[0] === 'fin') render();
});
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.dataset.campo === 'nota-dia' || t.dataset.campo === 'nota-item' || t.dataset.campo === 'sensacion-fin') guardarCampo(t);
});
function guardarCampo(t) {
  const c = t.dataset.campo; if (!c) return;
  const f = t.dataset.f;
  if (c === 'sensacion-fin') { const l = S.logs[f] = S.logs[f] || { items: {}, nota: '' }; l.sensacionFin = t.value; }
  else if (c === 'nota-dia') { const l = S.logs[f] = S.logs[f] || { items: {}, nota: '' }; l.nota = t.value; }
  else if (c === 'nota-item') logItem(f, t.dataset.id).nota = t.value;
  else if (c === 'cal') { const li = logItem(f, t.dataset.id); li.cal[Number(t.dataset.k)] = t.value === '' ? null : Number(t.value); }
  else if (c === 'kg') logItem(f, t.dataset.id).kg = t.value === '' ? null : Number(t.value);
  else if (c === 'set') {
    const li = logItem(f, t.dataset.id); li.sets = li.sets || []; li.sets[Number(t.dataset.k)] = t.value === '' ? null : Number(t.value);
    const af = document.querySelector(`.accion-fija[data-k="${t.dataset.k}"] .af-val`); if (af) af.textContent = t.value;
  }
  guardar();
}
document.addEventListener('submit', ev => {
  const fm = ev.target; ev.preventDefault();
  const d = Object.fromEntries(new FormData(fm));
  if (fm.dataset.form === 'disp') {
    const f = fm.dataset.f, dd = { sueno: Number(d.sueno), estres: Number(d.estres), fatiga: Number(d.fatiga), agujetas: Number(d.agujetas),
      horas: d.horas === '' ? null : Number(d.horas), sensacion: (d.sensacion || '').trim(), dolor: !!d.dolor, dolorZona: d.dolorZona || '', dolorInt: d.dolorInt === '' ? null : Number(d.dolorInt), enfermo: !!d.enfermo };
    const sem = semaforoDisposicion(dd, sumasDispPrevias(f));
    const dia = S.logs[f] = S.logs[f] || { items: {}, nota: '' };
    dia.disp = { ...dd, ...sem }; render.editarDisp = null;
    toast({ verde: '🟢 Plan normal', amarillo: '🟡 Día ligero: una serie menos por ejercicio', rojo: '🔴 Hoy no entrenes fuerte' }[sem.semaforo]);
  } else if (fm.dataset.form === 'tests') {
    const f = fm.dataset.f; let n = 0;
    for (const k of ['flexiones', 'dominadas', 'plancha']) {
      if (d[k] === '' || d[k] == null) continue;
      S.pruebas = S.pruebas.filter(r => !(r.d === f && r.k === k)); S.pruebas.push({ d: f, k, v: Number(d[k]) }); n++;
    }
    if (n) toast('📏 Test guardado');
  } else if (fm.dataset.form === 'prueba') {
    if (d.v === '') return;
    S.pruebas.push({ d: d.d, k: d.k, v: Number(d.v) });
    toast('Prueba guardada');
  } else if (fm.dataset.form === 'medida') {
    if (d.peso === '' && d.cintura === '') return;
    S.medidas.push({ d: d.d, peso: d.peso === '' ? null : Number(d.peso), cintura: d.cintura === '' ? null : Number(d.cintura) });
    syncPeso(); toast('Medida guardada');
  }
  guardar(); render();
});

// ---------- Exportar / importar ----------
async function exportar() {
  const datos = JSON.stringify({ app: 'workout', version: 1, exportado: new Date().toISOString(), datos: S }, null, 1);
  const nombre = `workout-${hoyStr()}.json`;
  const file = new File([datos], nombre, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Copia de Workout' }); copiaHecha(); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = nombre; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  copiaHecha();
}
function copiaHecha() { S.ultimaCopia = new Date().toISOString(); guardar(); if (ruta[0] === 'hoy') render(); }
function importar(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const j = JSON.parse(r.result);
      const d = j.datos || j;
      if (!d || typeof d !== 'object' || !d.logs || !d.perfil) throw new Error('formato');
      if (!confirm('¿Reemplazar tus datos actuales por los del archivo?')) return;
      S = d; S.v = 1; normalizar(); S.ultimaCopia = new Date().toISOString(); guardar(); setTema(); render(); toast('Datos importados');
    } catch (e) { alert('El archivo no es una copia válida de Workout.'); }
  };
  r.readAsText(file);
}

// ---------- Inicio ----------
cargar().then(() => {
  setTema();
  if (!location.hash) location.replace('#/hoy');
  render();
  intentarEnvios();
  setTimeout(() => subirCopia(), 3000);
  cargarPlanEntrenador();
});
document.getElementById('bt-pausa').addEventListener('click', () => pausarTimer());
document.getElementById('bt-stop').addEventListener('click', () => pararTimer());
// Actualizaciones: busca versión nueva al abrir/volver a la app y recarga sola cuando la hay
const APP_VERSION = 'v24';
if ('serviceWorker' in navigator) {
  const habiaControlador = !!navigator.serviceWorker.controller;
  let recargado = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habiaControlador || recargado) return;
    recargado = true; toast('⬆️ App actualizada'); setTimeout(() => location.reload(), 600);
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const buscar = () => reg.update().catch(() => {});
    buscar();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') buscar(); });
  }).catch(() => {});
}
// Al volver a la app a otro día, refresca "Hoy"
let diaVisto = hoyStr();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && hoyStr() !== diaVisto) { diaVisto = hoyStr(); render(); } });
