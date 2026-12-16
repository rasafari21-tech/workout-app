# Workout

App web (PWA) de entrenamiento en casa, en español, pensada para iPhone: se abre en Safari y se agrega a la
pantalla de inicio. Funciona sin conexión y guarda todo en el teléfono (localStorage), con exportar/importar en JSON.

- **Hoy**: sesión del día, cada ejercicio marcable como hecho / no hecho, series y repeticiones.
- **Ejercicio**: ilustración animada, mapa muscular, círculos de repeticiones / descanso / series, registro de
  repeticiones por serie y temporizador de descanso con sonido y vibración.
- **Calendario**: cada día con su sesión y % completado.
- **Progreso**: gráficas por ejercicio, pruebas (flexiones, dominadas, plancha), peso corporal y cintura.
- **Perfil**: IMC, % de grasa (US Navy), gasto basal (Mifflin-St Jeor o el tuyo) y mantenimiento como referencia (sin objetivos de comida por ahora).
- **Progresión**: sugerencia de cada día con reglas visibles (doble progresión), valor anterior en cada serie, repeticiones en reserva,
  récords en vivo, resumen de sesión para compartir, racha semanal con comodín, semana de descarga, tests de máximos,
  escaleras de variantes y sustitución de ejercicios.
- **Extras**: exportar entrenos al Calendario (.ics), avisos de voz, mapa de volumen semanal, modo «grease the groove»,
  resumen final del plan y export CSV.

Sin dependencias ni compilación: HTML, CSS y JavaScript. Los datos se guardan en IndexedDB (con migración automática
desde la versión anterior en localStorage). Pruebas de las reglas: `node tests/progresion.test.js`. Para probar en local: `python3 -m http.server` y abrir
`http://localhost:8000`.

Al publicar cambios, sube la constante `VERSION` de `sw.js` para que el iPhone descargue la nueva versión.

## Licencias
- Código: de uso personal del autor del repositorio.
- Animaciones e imágenes de ejercicios (`img/gv/`): **© Gym visual — https://gymvisual.com/**, tomadas de
  [exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset). No están cubiertas por la licencia del código;
  ver `img/gv/AVISO.md`.
