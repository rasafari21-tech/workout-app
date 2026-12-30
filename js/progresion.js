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
    const reps = Array(s).fill(descarga && ex.tipo === 'tiempo' ? Math.round(mn * 0.75) : mn);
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
    // Se quita según lo cerca del fallo que quedó la última vez, para terminar con 2-3 en reserva
    const reps = Array.from({ length: s }, (_, k) => {
      const v = prev[k] != null ? prev[k] : Math.min(...vals);
      if (ex.tipo === 'tiempo') return Math.max(5, Math.round(v * 0.8));
      const r = rir[k] != null ? rir[k] : (rir.length ? rir[rir.length - 1] : null);
      return Math.max(1, Math.min(mx, v - (r === 3 ? 0 : r === 0 ? 3 : 1)));
    });
    const nombre = descarga === 'ligera' ? 'Día ligero' : 'Descarga';
    return { tipo: 'descarga', reps, kg: kgPrev, titulo: `${nombre}: ${fmt(reps)}`,
      motivo: `${antes} ${nombre}: menos series y un poco menos de repeticiones, misma carga, sin subir. Termina con 2-3 o más en reserva.` };
  }
  if (completas && fallo) {
    const reps = rellena(prev, mx);
    return { tipo: 'mantener', reps, kg: kgPrev, titulo: `Repite: ${fmt(reps)}`,
      motivo: `${antes} Llegaste al máximo, pero alguna serie fue al fallo (0 en reserva). Repite hasta hacerlo con 1-2 en reserva y entonces sube.` };
  }
  if (completas) {
    if (ex.tipo === 'tiempo') {
      if (esc.sig && best >= 60) {
        const reps = Array(s).fill(Math.max(20, mn - 10));
        return { tipo: 'subir', reps, kg: null, variante: esc.sig, titulo: `Cambia a «${esc.sig.n}»`,
          motivo: `${antes} Ya aguantas 60 s o más con buena postura: más segundos aportan poco. Pasa a «${esc.sig.n}» (más difícil) y deja la plancha larga solo para los tests.` };
      }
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
  if (rir.some(x => x === 3)) {
    // «3+» dentro del rango = sobraban repeticiones: subir hasta +2 por serie sin pasar del tope
    const base = Math.max(...vals);
    const reps = Array.from({ length: s }, (_, k) => Math.min(mx, Math.max(prev[k] != null ? prev[k] : base, mn) + 2));
    return { tipo: 'subir', reps, kg: kgPrev, titulo: `Sube: ${fmt(reps)}`,
      motivo: `${antes} Marcaste «3+» (te sobraban repeticiones): hoy +2 por serie hasta el tope del rango (${mx}${u}) con la misma carga.` };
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

// ---------- Revisión post-sesión (reglas de docs/guia-revision-sesiones.md) ----------
const RIR_TXT = r => r === 0 ? '0' : r === 1 ? '1-2' : r === 3 ? '3+' : '–';

/** Lee lo que escribes (cómo te sientes, notas) y detecta señales. Devuelve {dolor, alarma, fatiga, animoBajo, positivo, frases} */
function analizarTexto(txt) {
  const t = String(txt || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const hay = re => re.test(t);
  const r = {
    alarma: hay(/mare|desmay|dolor (en el|de) pecho|pecho me duele|palpitac|falta de aire|no puedo respirar|fiebre|vomit/),
    dolor: hay(/dolor|duele|molest|pinchaz|punzad|crujid|chasquid|lesion|torc|esguince|hinchad|tendon|articulac/) && !hay(/sin dolor|no (me )?duele|nada de dolor|ningun dolor/),
    fatiga: hay(/cansad|agotad|reventad|sin energia|fatiga|dormi (mal|poco)|sueno|desvel|muerto/),
    animoBajo: hay(/desmotiv|sin ganas|no tengo ganas|triste|estresad|ansios|aburrid|harto/),
    estimulante: hay(/monster|red ?bull|energetic|bebida energ|pre-?entreno|preworkout|burn|cafeina|cafe doble|speed/),
    positivo: hay(/bien|genial|excelente|fuerte|con energia|motivad|facil|me senti super|increible/) && !hay(/no (me )?(senti|siento) bien|mal/)
  };
  if (r.alarma || r.dolor) r.positivo = false;
  r.alguna = r.alarma || r.dolor || r.fatiga || r.animoBajo || r.positivo;
  return r;
}

/** Analiza un ejercicio de la sesión. x: {e, n, s, r:[mn,mx], sets, rir, kg, tiempo, peso, st, prev:{sets,kg}|null, prev2:{sets,kg}|null, record} */
function analizarEjercicio(x) {
  const out = { e: x.e, id: x.id, n: x.n, fuertes: [], necesidades: [], alertas: [], decision: null, motivo: '' };
  const vals = (x.sets || []).slice(0, x.s).filter(v => v != null);
  const estimadas = (x.est || []).slice(0, x.s).filter(Boolean).length;
  if (vals.length && estimadas >= vals.length) {
    out.decision = 'mantener'; out.estimado = true;
    out.motivo = 'Repeticiones estimadas (marcado como hecho sin escribirlas): no se usan para decidir. Registra las series reales para que el plan se ajuste.';
    out.necesidades.push(`${x.n}: sin repeticiones reales registradas.`);
    return out;
  }
  const u = x.tiempo ? ' s' : '';
  if (!vals.length) {
    if (x.st === 'no') { out.necesidades.push(`${x.n}: no se hizo.`); out.decision = 'mantener'; out.motivo = 'No hecho: repetir la próxima vez sin cambios.'; }
    return out;
  }
  const [mn, mx] = x.r, rir = (x.rir || []).slice(0, x.s);
  const total = vals.reduce((a, v) => a + v, 0);
  const tot = o => o ? o.sets.slice(0, x.s).filter(v => v != null).reduce((a, v) => a + v, 0) : null;
  const tPrev = tot(x.prev), tPrev2 = tot(x.prev2);
  const mismaCarga = o => o && (o.kg || 0) === (x.kg || 0);
  const caida = vals.length >= 2 && vals[0] > 0 ? (vals[0] - vals[vals.length - 1]) / vals[0] : null;
  const todasTope = vals.length >= x.s && vals.every(v => v >= mx);
  const algunaFacil = rir.some(v => v === 3);
  const falloPronto = rir.slice(0, 2).some(v => v === 0) && x.s > 2;
  const primeraBaja = vals[0] < mn;
  const prevTope = x.prev && x.prev.sets.slice(0, x.s).filter(v => v != null).length >= x.s && x.prev.sets.slice(0, x.s).every(v => v != null && v >= mx);
  const prevPrimeraBaja = x.prev && x.prev.sets[0] != null && x.prev.sets[0] < mn;

  // Puntos fuertes
  if (x.record) out.fuertes.push(`${x.n}: ¡récord! ${x.record}.`);
  const nPrev = x.prev ? x.prev.sets.slice(0, x.s).filter(v => v != null).length : 0;
  const bestPrev = nPrev ? Math.max(...x.prev.sets.slice(0, x.s).filter(v => v != null)) : null;
  const mismasSeries = nPrev === vals.length;
  if (tPrev != null && mismasSeries && mismaCarga(x.prev) && total > tPrev + 1) out.fuertes.push(`${x.n}: +${total - tPrev}${u || ' reps'} totales frente a la vez anterior (${tPrev} → ${total}).`);
  if (todasTope) out.fuertes.push(`${x.n}: máximo del rango (${mx}${u}) en todas las series.`);
  if (caida != null && caida <= 0.2 && rir.some(v => v === 1) && !todasTope && vals.length >= 3) out.fuertes.push(`${x.n}: series constantes (caída ${Math.round(caida * 100)} %) con 1-2 en reserva, como pide el plan.`);

  // Alertas de coherencia y técnica
  if (caida != null && caida > 0.33 && vals.length >= 2) out.alertas.push(`${x.n}: las repeticiones caen ${Math.round(caida * 100)} % de la primera a la última serie. Revisa que respetes el descanso; si fue correcto, la primera serie estaba más cerca del fallo de lo que marcaste.`);
  if (caida === 0 && vals.length >= 3 && rir.length && rir.every(v => v === 1)) out.alertas.push(`${x.n}: sin ninguna caída con «1-2 en reserva» en todas: probablemente te quedaban más. Cuenta como «3+».`);
  const best = Math.max(...vals);
  if (bestPrev && mismaCarga(x.prev) && best > bestPrev * 1.3 && best - bestPrev >= 3) out.alertas.push(`${x.n}: tu mejor serie subió más de un 30 % de golpe (${bestPrev} → ${best}). Comprueba que el recorrido y el ritmo fueron completos.`);

  // Decisión (una por ejercicio)
  if (falloPronto) { out.decision = 'regresar'; out.motivo = 'Fallo (0 en reserva) ya en las primeras series: baja 2-4 kg o usa una variante más fácil y cuenta solo repeticiones limpias.'; out.necesidades.push(`${x.n}: llegaste al fallo demasiado pronto.`); }
  else if (primeraBaja && prevPrimeraBaja) { out.decision = 'regresar'; out.motivo = `Primera serie por debajo de ${mn}${u} dos sesiones seguidas: variante más fácil o menos mochila.`; out.necesidades.push(`${x.n}: dos sesiones por debajo del rango.`); }
  else if (primeraBaja) { out.decision = 'mantener'; out.motivo = `Una sesión por debajo de ${mn}${u}: se mantiene y se anota el contexto (sueño, descanso). Si se repite, se regresa.`; out.necesidades.push(`${x.n}: por debajo del mínimo del rango.`); }
  else if (todasTope && (algunaFacil || x.peso)) { out.decision = 'progresar'; out.motivo = x.peso ? 'Tope del rango en todas las series: +1-2 kg de mochila y vuelve al mínimo del rango.' : 'Tope del rango con series fáciles (3+): sube +1 repetición por serie o menos ayuda.'; }
  else if (todasTope && prevTope) { out.decision = 'progresar (variante)'; out.motivo = 'Tope del rango con técnica limpia dos sesiones seguidas: sube un peldaño de la escalera.'; }
  else if (todasTope) { out.decision = 'sumar'; out.motivo = 'Tope del rango esta vez: repite y, si vuelve a salir limpio, sube de variante o de carga.'; }
  else if (tPrev != null && tPrev2 != null && mismaCarga(x.prev) && mismaCarga(x.prev2) && total <= tPrev && tPrev <= tPrev2) {
    out.decision = 'cambiar una variable'; out.motivo = 'Sin progreso en 3 sesiones con la misma carga: cambia UNA cosa (tempo, pausa, +1 serie o microcarga) y anótalo.'; out.necesidades.push(`${x.n}: estancado 3 sesiones.`);
  } else { out.decision = 'sumar'; out.motivo = 'Dentro del rango: misma carga y variante, intenta +1 repetición en al menos una serie.'; }
  if (algunaFacil && out.decision === 'sumar') out.motivo += ' Marcaste «3+»: aprieta más, esas series casi no cuentan como duras.';
  const tn = analizarTexto(x.nota);
  if (tn.dolor || tn.alarma) {
    out.decision = 'mantener'; out.dolor = true;
    out.motivo = `Escribiste «${String(x.nota).slice(0, 60)}»: no se progresa este ejercicio. Usa una variante sin dolor o menos recorrido; si se repite en 2 sesiones, se cambia el ejercicio.`;
    out.alertas.unshift(`${x.n}: mencionaste dolor o molestia en la nota.`);
  }
  return out;
}

/** Revisión completa. items: lista para analizarEjercicio; extra: {pct, disp, pendientes:[nombres no hechos]} */
function revisarSesion(items, extra = {}) {
  const ej = items.map(analizarEjercicio).filter(a => a.decision);
  const fuertes = ej.flatMap(a => a.fuertes), necesidades = ej.flatMap(a => a.necesidades), alertas = ej.flatMap(a => a.alertas);
  if (extra.pct === 100) fuertes.unshift('Sesión completa al 100 %.');
  else if (extra.pct != null && extra.pct < 80) necesidades.unshift(`Sesión al ${extra.pct} %: anota por qué para saber si fue cansancio, tiempo o dolor.`);
  if (extra.disp && extra.disp.semaforo !== 'verde') alertas.unshift(`Llegaste en ${extra.disp.semaforo} (Hooper ${extra.disp.suma}): fue un día reducido. Las decisiones de abajo son para la próxima sesión normal; si hoy rindió bajo, no cuenta como estancamiento.`);
  const textos = (extra.textos || []).filter(x => x && x.txt);
  const señales = { alarma: false, dolor: false, fatiga: false, animoBajo: false, positivo: false };
  for (const { origen, txt } of textos) {
    const a = analizarTexto(txt);
    for (const k of Object.keys(señales)) señales[k] = señales[k] || a[k];
    if (a.alarma) alertas.unshift(`En «${origen}» escribiste «${txt.slice(0, 80)}»: mareo, pecho, fiebre o falta de aire son señales para PARAR y consultar a un médico.`);
    else if (a.dolor) alertas.unshift(`En «${origen}» mencionas dolor o molestia («${txt.slice(0, 80)}»). Si es articular, localizado o va a más, no es agujeta: no progreses esa zona.`);
    if (a.fatiga) necesidades.push(`En «${origen}» dices que estás cansado o dormiste mal: prioriza dormir 8-10 h; mientras dure, se mantiene sin subir.`);
    if (a.estimulante) necesidades.push(`En «${origen}» mencionas una bebida energética o estimulante: a tu edad la AAP recomienda evitarlas (mucha cafeína y azúcar) y pueden dar mareo o palpitaciones. Mejor agua y comida 2-3 h antes de entrenar.`);
    if (a.animoBajo) necesidades.push(`En «${origen}» se nota poco ánimo: está bien hacer la sesión mínima (calentamiento + los 2 primeros ejercicios). La constancia vale más que una sesión perfecta.`);
    if (a.positivo && !a.dolor && !a.fatiga && !señales.yaPositivo && (señales.yaPositivo = true)) fuertes.push(`Te sentiste bien («${txt.slice(0, 60)}»): buen día para apretar en las series clave.`);
  }
  if (extra.disp && extra.disp.dolor) alertas.unshift(`Dolor ${extra.disp.dolorZona || ''} ${extra.disp.dolorInt != null ? extra.disp.dolorInt + '/10' : ''}: no progreses ese ejercicio; si se repite o pasa de 4/10, cámbialo y consúltalo.`);
  const prio = [
    ej.find(a => a.decision === 'regresar'),
    ej.find(a => a.alertas.length),
    ej.find(a => a.decision === 'cambiar una variable'),
    ej.find(a => a.decision && a.decision.startsWith('progresar')),
    ej.find(a => a.decision === 'sumar')
  ].find(Boolean);
  let foco = 'Repite la sesión con la misma técnica y busca +1 repetición.';
  if (señales.alarma) foco = 'Lo primero es tu salud: con mareo, dolor en el pecho, fiebre o falta de aire no se entrena hasta consultar.';
  else if ((extra.disp && extra.disp.dolor) || señales.dolor || ej.some(a => a.dolor)) foco = 'Primero el dolor: variante sin dolor y no progreses esa zona. Cuéntame dónde y cuánto (0-10).';
  else if (prio) foco = prio.decision !== 'regresar' && prio.alertas.length ? prio.alertas[0] : `${prio.n}: ${prio.motivo}`;
  return { ejercicios: ej, fuertes: fuertes.slice(0, 5), necesidades: necesidades.slice(0, 5), alertas, foco, señales };
}

/** Semáforo de disposición (Hooper 1-7, más alto = peor). medias: sumas previas (para comparar desde la semana 3). */
function semaforoDisposicion(d, sumasPrevias = []) { // d puede reasignarse
  const items = [d.sueno, d.estres, d.fatiga, d.agujetas].map(Number);
  const suma = items.reduce((a, v) => a + (v || 0), 0);
  let semaforo = 'verde', motivo = 'Plan normal.';
  const base = sumasPrevias.length >= 10 ? sumasPrevias.reduce((a, v) => a + v, 0) / sumasPrevias.length : null;
  const tx = analizarTexto(d.sensacion);
  if (tx.alarma) { d = { ...d, enfermo: true }; }
  if (d.enfermo || (d.dolor && Number(d.dolorInt) >= 4) || items.some(v => v === 7)) {
    semaforo = 'rojo'; motivo = d.enfermo ? 'Síntomas de enfermedad: no entrenes hoy. Vuelve con 24 h sin fiebre y de forma gradual.' : d.dolor && Number(d.dolorInt) >= 4 ? 'Dolor de 4/10 o más: no entrenes esa zona; si es articular o empeora, consúltalo.' : 'Algo está en 7/7: hoy solo caminata o movilidad.';
  } else if (items.some(v => v >= 6) || (base != null && suma >= base + 4) || (d.horas != null && d.horas !== '' && Number(d.horas) < 7) || tx.dolor || (tx.fatiga && tx.animoBajo)) {
    semaforo = 'amarillo'; motivo = 'Sesión ligera: mismos ejercicios y carga, una serie menos por ejercicio, 2-3 en reserva y sin progresar.';
  }
  return { suma, semaforo, motivo };
}

if (typeof module !== 'undefined') module.exports = { sugerir, mediaMovil, calcularRecords, esRecord, rachaSemanal, debeDescargar, analizarEjercicio, revisarSesion, semaforoDisposicion, analizarTexto };
