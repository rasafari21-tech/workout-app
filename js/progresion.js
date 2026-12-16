'use strict';
// Reglas de progresión, récords, rachas y tendencias. Funciones puras (se prueban en Node).

const P_parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const P_dias = (a, b) => Math.round((P_parse(b) - P_parse(a)) / 86400000);
const MOCHILA_MAX = 12;

/**
 * Sugerencia para la sesión de hoy (doble progresión con reglas visibles).
 * it: {s, r:[min,max]} del día · ex: ficha del ejercicio · ult: {it, li} de la última vez o null
 * esc: {sig, ant} escalones vecinos de la escalera ({e, n}) · descarga: bool
 */
function sugerir(it, ex, ult, esc = {}, descarga = false) {
  const s = it.s, [mn, mx] = it.r, u = ex.tipo === 'tiempo' ? ' s' : '';
  const fmt = reps => {
    const iguales = reps.every(v => v === reps[0]);
    return iguales ? `${reps.length}×${reps[0]}${u}` : reps.map(v => v + u.trim()).join(' · ');
  };
  const rellena = (arr, v) => Array.from({ length: s }, (_, k) => arr[k] != null ? arr[k] : (v != null ? v : arr[arr.length - 1]));
  const vals = ult && ult.li && ult.li.sets ? ult.li.sets.slice(0, ult.it.s).filter(v => v != null) : [];
  if (!vals.length) {
    const reps = Array(s).fill(mn);
    return { tipo: 'inicio', reps, kg: null, titulo: `Hoy: ${fmt(reps)}`,
      motivo: `Primera vez que lo registras: empieza por el mínimo del rango (${mn}${u}) con técnica limpia y 1-2 repeticiones en reserva.` };
  }
  const prev = ult.li.sets.slice(0, ult.it.s);
  const kgPrev = ult.li.kg != null ? Number(ult.li.kg) : null;
  const rir = (ult.li.rir || []).slice(0, ult.it.s);
  const fallo = rir.some(x => x === 0);
  const completas = prev.length >= ult.it.s && prev.every(v => v != null && v >= mx);
  const best = Math.max(...vals);
  const antes = `La última vez: ${prev.map(v => v == null ? '–' : v).join(' · ')}${u}${kgPrev != null ? ` con ${kgPrev} kg` : ''}.`;

  if (descarga) {
    const reps = rellena(prev.map(v => v == null ? null : Math.max(mn, Math.min(v, mx))), mn).slice(0, s);
    return { tipo: 'descarga', reps, kg: kgPrev, titulo: `Descarga: ${fmt(reps)}`,
      motivo: `${antes} Semana de descarga: la mitad de series, sin subir repeticiones ni peso. Termina con 3 o más en reserva.` };
  }
  if (completas && fallo) {
    const reps = rellena(prev, mx);
    return { tipo: 'mantener', reps, kg: kgPrev, titulo: `Repite: ${fmt(reps)}`,
      motivo: `${antes} Llegaste al máximo, pero alguna serie fue al fallo (0 en reserva). Repite hasta hacerlo con 1-2 en reserva y entonces sube.` };
  }
  if (completas) {
    if (ex.tipo === 'tiempo') {
      const reps = rellena(prev.map(v => v + 5), mx + 5);
      return { tipo: 'subir', reps, kg: null, titulo: `Sube: ${fmt(reps)}`, motivo: `${antes} Aguantaste el máximo en todas las series: +5 s por serie.` };
    }
    if (ex.peso && (kgPrev == null || kgPrev < MOCHILA_MAX)) {
      const kg = kgPrev == null ? null : kgPrev + 1;
      const reps = Array(s).fill(mn);
      return { tipo: 'subir', reps, kg, titulo: `Sube peso: ${fmt(reps)}${kg != null ? ` con ${kg} kg` : ' con +1 kg'}`,
        motivo: `${antes} Llegaste al máximo (${mx}) en todas las series: +1 kg en la mochila y vuelve a ${mn} repeticiones (doble progresión).` };
    }
    const reps = rellena(prev.map(v => v + 1), mx + 1);
    const r = { tipo: 'subir', reps, kg: kgPrev, titulo: `Sube: ${fmt(reps)}`,
      motivo: `${antes} Completaste el máximo en todas las series: +1 repetición por serie (o menos ayuda de la silla).` };
    if (esc.sig && best >= mx + 3) { r.variante = esc.sig; r.motivo += ` Ya superas el rango por 3 o más: puedes probar el siguiente escalón, «${esc.sig.n}».`; }
    return r;
  }
  if (best < mn) {
    const reps = Array(s).fill(mn);
    const r = { tipo: 'bajar', reps, kg: kgPrev, titulo: `Mantén el objetivo: ${fmt(reps)}`,
      motivo: `${antes} Ninguna serie llegó al mínimo (${mn}${u}). Mantén el objetivo${ex.peso ? ', quita 1 kg de la mochila si hace falta' : ''} y usa más ayuda si no sale.` };
    if (esc.ant) { r.variante = esc.ant; r.motivo += ` Opción más fácil: «${esc.ant.n}».`; }
    return r;
  }
  const reps = rellena(prev.map(v => v == null ? null : Math.max(v, mn)), mn).slice(0, s);
  return { tipo: 'mantener', reps, kg: kgPrev, titulo: `Mantén: ${fmt(reps)}`,
    motivo: `${antes} No todas las series llegaron a ${mx}${u}: repite el mismo peso y busca completar el máximo en todas antes de subir.` };
}

/** Media de los últimos `dias` días para cada punto (tendencia del peso). puntos: [{x:'YYYY-MM-DD', y}] */
function mediaMovil(puntos, dias = 7) {
  const p = puntos.filter(q => q.y != null).slice().sort((a, b) => a.x < b.x ? -1 : 1);
  return p.map(q => {
    const ventana = p.filter(o => o.x <= q.x && P_dias(o.x, q.x) < dias);
    return { x: q.x, y: Math.round(ventana.reduce((a, o) => a + o.y, 0) / ventana.length * 100) / 100 };
  });
}

/**
 * Récords a partir de entradas cronológicas [{f, e, sets:[...], kg, tiempo}].
 * Devuelve { lista: [{f, e, tipo, valor, antes}], mejores: {e: {reps, volumen}} }
 */
function calcularRecords(entradas) {
  const mejores = {}, lista = [];
  const ord = entradas.slice().sort((a, b) => a.f < b.f ? -1 : a.f > b.f ? 1 : 0);
  for (const en of ord) {
    const vals = (en.sets || []).filter(v => v != null && v > 0);
    if (!vals.length) continue;
    const m = mejores[en.e];
    const best = Math.max(...vals);
    const vol = en.kg ? Math.max(...vals.map(v => v * en.kg)) : null;
    if (!m) { mejores[en.e] = { reps: best, volumen: vol, desde: en.f }; continue; }
    if (best > m.reps) { lista.push({ f: en.f, e: en.e, tipo: en.tiempo ? 'tiempo' : 'reps', valor: best, antes: m.reps }); m.reps = best; }
    if (vol != null && (m.volumen == null || vol > m.volumen)) {
      if (m.volumen != null) lista.push({ f: en.f, e: en.e, tipo: 'volumen', valor: vol, antes: m.volumen, kg: en.kg });
      m.volumen = vol;
    }
  }
  return { lista, mejores };
}

/** ¿El valor v (con kg) sería récord frente a los mejores previos m? */
function esRecord(v, kg, m) {
  if (!m || v == null) return null;
  if (v > m.reps) return { tipo: 'reps', antes: m.reps };
  if (kg && m.volumen != null && v * kg > m.volumen) return { tipo: 'volumen', antes: m.volumen };
  return null;
}

/**
 * Racha semanal. semanas: [{lunes, hechas, total, cerrada}] en orden. Una semana cuenta si hechas >= total - 1 (1 comodín).
 * Devuelve {actual, mejor, estaSemana}
 */
function rachaSemanal(semanas, comodines = 1) {
  let actual = 0, mejor = 0, run = 0;
  for (const w of semanas) {
    const cumple = w.hechas >= Math.max(1, w.total - comodines);
    if (cumple) { run++; mejor = Math.max(mejor, run); }
    else if (w.cerrada) run = 0;
  }
  actual = run;
  const ult = semanas[semanas.length - 1];
  return { actual, mejor, estaSemana: ult || null };
}

/**
 * ¿Conviene una descarga? series: {e: [mejor1, mejor2, ...]} cronológico; rirs: lista reciente de RIR registrados.
 */
function debeDescargar(series, rirs) {
  const motivos = [];
  for (const [e, v] of Object.entries(series)) {
    if (v.length >= 3) {
      const [a, b, c] = v.slice(-3);
      if (b < a && c < b) motivos.push(e);
    }
  }
  const ult = rirs.slice(-10);
  const fallos = ult.filter(x => x === 0).length;
  return { si: motivos.length > 0 || (ult.length >= 6 && fallos >= 5), bajan: motivos, fallos };
}

if (typeof module !== 'undefined') module.exports = { sugerir, mediaMovil, calcularRecords, esRecord, rachaSemanal, debeDescargar };
