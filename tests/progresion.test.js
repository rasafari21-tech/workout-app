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
  assert.equal(r.tipo, 'descarga'); assert.deepEqual(r.reps, [6, 6]);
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
console.log(`\n${n} pruebas correctas`);
