// Pruebas de las reglas de progresión: node tests/progresion.test.js
const assert = require('assert');
const P = require('../js/progresion.js');
const flex = { tipo: undefined }, mochila = { peso: true }, plancha = { tipo: 'tiempo' };
const it = (s, r) => ({ s, r });
const ult = (s, r, sets, extra = {}) => ({ it: it(s, r), li: { sets, ...extra } });
let n = 0; const t = (nombre, fn) => { fn(); n++; console.log('✓', nombre); };

t('sin historial: empieza por el mínimo', () => {
  const r = P.sugerir(it(4, [4, 6]), flex, null);
  assert.equal(r.tipo, 'inicio'); assert.deepEqual(r.reps, [4, 4, 4, 4]);
});
t('todas al máximo: +1 rep por serie', () => {
  const r = P.sugerir(it(4, [4, 6]), flex, ult(4, [4, 6], [6, 6, 6, 6]));
  assert.equal(r.tipo, 'subir'); assert.deepEqual(r.reps, [7, 7, 7, 7]);
});
t('al máximo pero con fallo (RIR 0): repetir', () => {
  const r = P.sugerir(it(3, [8, 12]), flex, ult(3, [8, 12], [12, 12, 12], { rir: [1, 1, 0] }));
  assert.equal(r.tipo, 'mantener');
});
t('fallo parcial: mantener', () => {
  const r = P.sugerir(it(4, [4, 6]), flex, ult(4, [4, 6], [6, 6, 5, 4]));
  assert.equal(r.tipo, 'mantener'); assert.deepEqual(r.reps, [6, 6, 5, 4]);
});
t('la mejor serie no llega al mínimo: bajar/mantener objetivo con variante fácil', () => {
  const r = P.sugerir(it(3, [5, 8]), flex, ult(3, [5, 8], [3, 2, 2]), { ant: { e: 'x', n: 'Más fácil' } });
  assert.equal(r.tipo, 'bajar'); assert.deepEqual(r.reps, [5, 5, 5]); assert.equal(r.variante.n, 'Más fácil');
});
t('con mochila al máximo: +1 kg y vuelve al mínimo', () => {
  const r = P.sugerir(it(4, [12, 15]), mochila, ult(4, [12, 15], [15, 15, 15, 15], { kg: 8 }));
  assert.equal(r.kg, 9); assert.deepEqual(r.reps, [12, 12, 12, 12]);
});
t('mochila al tope de 12 kg: +1 rep', () => {
  const r = P.sugerir(it(3, [10, 10]), mochila, ult(3, [10, 10], [10, 10, 10], { kg: 12 }));
  assert.equal(r.kg, 12); assert.deepEqual(r.reps, [11, 11, 11]);
});
t('tiempo al máximo: +5 s', () => {
  const r = P.sugerir(it(2, [40, 40]), plancha, ult(2, [40, 40], [40, 45]));
  assert.deepEqual(r.reps, [45, 50]);
});
t('muy por encima del rango: propone siguiente escalón', () => {
  const r = P.sugerir(it(3, [10, 15]), flex, ult(3, [10, 15], [18, 18, 18]), { sig: { e: 'flex', n: 'Flexiones' } });
  assert.equal(r.variante.e, 'flex');
});
t('descarga: sin subir', () => {
  const r = P.sugerir(it(2, [4, 6]), flex, ult(4, [4, 6], [6, 6, 6, 6]), {}, true);
  assert.equal(r.tipo, 'descarga'); assert.deepEqual(r.reps, [5, 5]);
});
t('media móvil de 7 días', () => {
  const m = P.mediaMovil([{ x: '2027-01-01', y: 78 }, { x: '2027-01-03', y: 77 }, { x: '2027-01-10', y: 76 }]);
  assert.deepEqual(m.map(p => p.y), [78, 77.5, 76]);
});
t('récords: reps y volumen, el primer registro no cuenta', () => {
  const r = P.calcularRecords([
    { f: '2026-12-14', e: 'a', sets: [6, 5] }, { f: '2026-12-16', e: 'a', sets: [7] },
    { f: '2026-12-15', e: 'b', sets: [10], kg: 8 }, { f: '2026-12-17', e: 'b', sets: [10], kg: 9 }]);
  assert.equal(r.lista.length, 2); assert.equal(r.lista[0].tipo, 'reps'); assert.equal(r.lista[1].tipo, 'volumen');
  assert.deepEqual(P.esRecord(8, null, r.mejores.a), { tipo: 'reps', antes: 7 });
  assert.equal(P.esRecord(7, null, r.mejores.a), null);
});
t('racha semanal con 1 comodín', () => {
  const r = P.rachaSemanal([{ hechas: 6, total: 6, cerrada: true }, { hechas: 5, total: 6, cerrada: true }, { hechas: 3, total: 6, cerrada: true }, { hechas: 6, total: 6, cerrada: true }, { hechas: 2, total: 6, cerrada: false }]);
  assert.equal(r.actual, 1); assert.equal(r.mejor, 2);
});
t('descarga: dos bajadas seguidas o muchos fallos', () => {
  assert.equal(P.debeDescargar({ a: [8, 7, 6] }, []).si, true);
  assert.equal(P.debeDescargar({ a: [8, 9, 8] }, [1, 1, 3]).si, false);
  assert.equal(P.debeDescargar({}, [0, 0, 0, 0, 0, 1]).si, true);
});
t('plancha: a partir de 60 s propone la variante más difícil', () => {
  const r = P.sugerir(it(2, [40, 40]), plancha, ult(2, [40, 40], [60, 60]), { sig: { e: 'plancha_rkc', n: 'Plancha RKC' } });
  assert.equal(r.variante.e, 'plancha_rkc');
});
const base = { e: 'x', n: 'Flexiones', s: 3, r: [6, 10], rir: [], kg: null, st: null, prev: null, prev2: null };
t('revisión: tope + 3+ → progresar', () => {
  const a = P.analizarEjercicio({ ...base, sets: [10, 10, 10], rir: [3, 1, 1] }); assert.equal(a.decision, 'progresar');
});
t('revisión: fallo en serie 1 → regresar', () => {
  const a = P.analizarEjercicio({ ...base, sets: [7, 5, 4], rir: [0, 0, 0] }); assert.equal(a.decision, 'regresar');
});
t('revisión: por debajo del mínimo una vez → mantener; dos veces → regresar', () => {
  assert.equal(P.analizarEjercicio({ ...base, sets: [5, 5, 4] }).decision, 'mantener');
  assert.equal(P.analizarEjercicio({ ...base, sets: [5, 5, 4], prev: { sets: [5, 4, 4], kg: null } }).decision, 'regresar');
});
t('revisión: estancado 3 sesiones → cambiar una variable', () => {
  const a = P.analizarEjercicio({ ...base, sets: [8, 7, 7], prev: { sets: [8, 7, 7], kg: null }, prev2: { sets: [8, 8, 7], kg: null } });
  assert.equal(a.decision, 'cambiar una variable');
});
t('revisión: alertas de caída grande, caída cero con 1-2 y salto >30 %', () => {
  assert.ok(P.analizarEjercicio({ ...base, sets: [10, 7, 5] }).alertas.length);
  assert.ok(P.analizarEjercicio({ ...base, sets: [8, 8, 8], rir: [1, 1, 1] }).alertas.some(x => x.includes('3+')));
  assert.ok(P.analizarEjercicio({ ...base, sets: [10, 10, 9], prev: { sets: [7, 7, 6], kg: null } }).alertas.some(x => x.includes('30 %')));
});
t('revisión completa: foco prioriza regresar', () => {
  const r = P.revisarSesion([{ ...base, sets: [10, 10, 10], rir: [3] }, { ...base, e: 'y', n: 'Dominadas', sets: [2, 1, 1], rir: [0, 0, 0] }], { pct: 100 });
  assert.ok(r.foco.startsWith('Dominadas')); assert.equal(r.fuertes[0], 'Sesión completa al 100 %.');
});
t('disposición: verde, amarillo y rojo', () => {
  assert.equal(P.semaforoDisposicion({ sueno: 2, estres: 3, fatiga: 2, agujetas: 3, horas: 8.5 }).semaforo, 'verde');
  assert.equal(P.semaforoDisposicion({ sueno: 6, estres: 3, fatiga: 2, agujetas: 3 }).semaforo, 'amarillo');
  assert.equal(P.semaforoDisposicion({ sueno: 2, estres: 2, fatiga: 2, agujetas: 2, horas: 6 }).semaforo, 'amarillo');
  assert.equal(P.semaforoDisposicion({ sueno: 2, estres: 2, fatiga: 2, agujetas: 2, dolor: true, dolorInt: 5 }).semaforo, 'rojo');
  assert.equal(P.semaforoDisposicion({ sueno: 2, estres: 2, fatiga: 2, agujetas: 2, enfermo: true }).semaforo, 'rojo');
});
t('texto libre: dolor, alarma, cansancio y ánimo', () => {
  assert.ok(P.analizarTexto('me duele el hombro derecho').dolor);
  assert.ok(!P.analizarTexto('sin dolor, todo bien').dolor);
  assert.ok(P.analizarTexto('Me mareé en la tercera serie').alarma);
  assert.ok(P.analizarTexto('dormí mal y estoy cansado').fatiga);
  assert.ok(P.analizarTexto('hoy sin ganas').animoBajo);
  assert.ok(P.analizarTexto('Me sentí genial, con energía').positivo);
});
t('revisión: nota con dolor bloquea la progresión y cambia el foco', () => {
  const r = P.revisarSesion([{ ...base, sets: [10, 10, 10], rir: [3], nota: 'molestia en el codo' }], { textos: [{ origen: 'cómo me siento', txt: 'cansado, dormí poco' }] });
  assert.equal(r.ejercicios[0].decision, 'mantener'); assert.ok(r.foco.startsWith('Primero el dolor')); assert.ok(r.necesidades.some(x => x.includes('cansado')));
});
t('disposición: texto con dolor pasa a amarillo; con mareo a rojo', () => {
  assert.equal(P.semaforoDisposicion({ sueno: 2, estres: 2, fatiga: 2, agujetas: 2, sensacion: 'me molesta la rodilla' }).semaforo, 'amarillo');
  assert.equal(P.semaforoDisposicion({ sueno: 2, estres: 2, fatiga: 2, agujetas: 2, sensacion: 'tengo un poco de mareo' }).semaforo, 'rojo');
});
t('dentro del rango con «3+»: +2 por serie hasta el tope', () => {
  const r = P.sugerir(it(4, [12, 15]), mochila, ult(4, [12, 15], [12, null, null, 12], { rir: [3], kg: 8 }));
  assert.equal(r.tipo, 'subir'); assert.deepEqual(r.reps, [14, 14, 14, 14]); assert.equal(r.kg, 8);
});
t('series estimadas: no deciden ni alertan', () => {
  const a = P.analizarEjercicio({ ...base, sets: [10, 10, 10], est: [true, true, true], rir: [3] });
  assert.equal(a.decision, 'mantener'); assert.ok(a.estimado);
});
t('salto >30 % se mide con la mejor serie, no con totales de distinto nº de series', () => {
  const a = P.analizarEjercicio({ ...base, sets: [7, 7, 7], prev: { sets: [null, null, 8], kg: null } });
  assert.ok(!a.alertas.some(x => x.includes('30 %')));
});
t('día ligero: menos repeticiones según la reserva de la última vez, sin forzar el mínimo', () => {
  const r = P.sugerir(it(3, [10, 15]), flex, ult(3, [10, 15], [12, 12, 8], { rir: [3, 1, 0] }), {}, 'ligera');
  assert.deepEqual(r.reps, [12, 11, 5]); assert.ok(r.titulo.startsWith('Día ligero'));
});
console.log(`\n${n} pruebas correctas`);
