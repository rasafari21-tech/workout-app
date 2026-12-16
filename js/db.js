'use strict';
// Almacenamiento en IndexedDB con respaldo en localStorage.
const DB = (() => {
  const NOMBRE = 'workout', ALMACEN = 'estado', CLAVE = 'S';
  const LS = 'workout-v1', LS_RESPALDO = 'workout-v1-respaldo';
  let dbp = null;

  function abrir() {
    if (dbp) return dbp;
    dbp = new Promise((ok, mal) => {
      if (!('indexedDB' in self)) { mal(new Error('sin IndexedDB')); return; }
      const r = indexedDB.open(NOMBRE, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ALMACEN);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => mal(r.error);
      r.onblocked = () => mal(new Error('bloqueado'));
    });
    return dbp;
  }
  async function tx(modo, fn) {
    const db = await abrir();
    return new Promise((ok, mal) => {
      const t = db.transaction(ALMACEN, modo), st = t.objectStore(ALMACEN);
      const req = fn(st);
      t.oncomplete = () => ok(req && req.result);
      t.onerror = () => mal(t.error);
      t.onabort = () => mal(t.error);
    });
  }

  let usaLS = false;
  async function leer() {
    try {
      let v = await tx('readonly', st => st.get(CLAVE));
      if (!v) {
        // Migración desde la versión anterior (localStorage)
        const viejo = localStorage.getItem(LS);
        if (viejo) {
          v = JSON.parse(viejo);
          await tx('readwrite', st => st.put(v, CLAVE));
          localStorage.setItem(LS_RESPALDO, viejo);
          localStorage.removeItem(LS);
        }
      }
      return v || null;
    } catch (e) {
      usaLS = true;
      try { return JSON.parse(localStorage.getItem(LS)); } catch (e2) { return null; }
    }
  }
  let pendiente = null, escribiendo = false;
  async function escribir(obj) {
    pendiente = JSON.parse(JSON.stringify(obj));
    if (escribiendo) return;
    escribiendo = true;
    while (pendiente) {
      const v = pendiente; pendiente = null;
      if (usaLS) { try { localStorage.setItem(LS, JSON.stringify(v)); } catch (e) { /* lleno */ } continue; }
      try { await tx('readwrite', st => st.put(v, CLAVE)); }
      catch (e) { usaLS = true; try { localStorage.setItem(LS, JSON.stringify(v)); } catch (e2) { /* lleno */ } }
    }
    escribiendo = false;
  }
  async function borrar() {
    try { await tx('readwrite', st => st.delete(CLAVE)); } catch (e) { /* nada */ }
    localStorage.removeItem(LS);
  }
  return { leer, escribir, borrar, get modo() { return usaLS ? 'localStorage' : 'IndexedDB'; } };
})();
