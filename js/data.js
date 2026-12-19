// Plan de entrenamiento, catálogo de ejercicios y datos iniciales.
'use strict';

// Grupos musculares del mapa corporal
const GRUPOS = {
  pecho: 'Pectoral', espalda: 'Espalda', piernas: 'Piernas',
  gluteos: 'Glúteos', hombros: 'Hombros', abdomen: 'Abdomen', brazos: 'Brazos'
};

// Imágenes: © Gym visual (via hasaneyldrm/exercises-dataset). img = id del dataset (img/gv/<id>.gif y .jpg).
// alt = true si la imagen no es exactamente el ejercicio (es la alternativa libre más parecida).
const EJ = {
  calentamiento: { n: 'Calentamiento', tipo: 'info', g: [], img: null,
    cue: '5-8 min de calentamiento dinámico. Marca cada paso.',
    pasos: [
      '1 min de marcha o skipping suave en el sitio',
      'Círculos de brazos y hombros: 10 adelante y 10 atrás',
      'Gato-camello en cuadrupedia: 8 repeticiones',
      'Rotaciones de cadera y tobillos: 10 por lado',
      '10 sentadillas sin peso, lentas',
      '10 retracciones escapulares (de pie o colgado si hay barra)',
      'Series de aproximación: 1 serie fácil del primer ejercicio (la mitad de repeticiones)'
    ] },
  flex_mesa: { n: 'Flexiones con manos en la mesa', g: ['pecho'], g2: ['brazos', 'hombros'], img: '0493',
    cue: 'Manos en el borde de una mesa firme, cuerpo recto. Es la versión más fácil de la flexión.' },
  colgado: { n: 'Colgado de la barra', tipo: 'tiempo', g: ['espalda'], g2: ['brazos'], img: '0688', alt: true, barra: true,
    cue: 'Cuelga con brazos estirados y hombros activos (no hundidos). Respira.' },
  dominada: { n: 'Dominadas', g: ['espalda'], g2: ['brazos'], img: '0652', barra: true,
    cue: 'Desde brazos estirados, sube hasta pasar la barbilla y baja en 2-3 s sin balanceo.' },
  flex_neg3: { n: 'Flexiones bajando en 3 s', g: ['pecho'], g2: ['brazos', 'hombros'], img: '0662',
    cue: 'Cuerpo en línea recta, codos a ~45°. Baja en 3 s, sube controlado.' },
  flex_pausa: { n: 'Flexiones con pausa de 2 s', g: ['pecho'], g2: ['brazos', 'hombros'], img: '0662',
    cue: 'Baja en 2-3 s, mantén 2 s a un par de centímetros del suelo y sube.' },
  flex_manos_silla: { n: 'Flexiones con manos en la silla', g: ['pecho'], g2: ['brazos', 'hombros'], img: '0493',
    cue: 'Manos en el borde de una silla firme (contra la pared). Pecho al borde, cuerpo recto.' },
  flex_pies_silla: { n: 'Flexiones con pies en la silla', g: ['pecho', 'hombros'], g2: ['brazos'], img: '0279',
    cue: 'Pies sobre la silla, manos en el suelo. Abdomen y glúteos apretados.' },
  flex: { n: 'Flexiones', g: ['pecho'], g2: ['brazos', 'hombros'], img: '0662', cue: 'Cuerpo recto, baja controlado.' },
  pike: { n: 'Flexiones pike', g: ['hombros'], g2: ['brazos'], img: '3662', alt: true,
    cue: 'Cadera alta (forma de V invertida). Baja la cabeza hacia el suelo entre las manos.' },
  dom_neg5: { n: 'Dominadas negativas bajando en 5 s', g: ['espalda'], g2: ['brazos'], img: '0652', barra: true,
    cue: 'Sube con ayuda de la silla, aguanta arriba y baja en 5 s hasta brazos estirados.' },
  dom_neg: { n: 'Dominadas negativas', g: ['espalda'], g2: ['brazos'], img: '0652', barra: true,
    cue: 'Sube con la silla y baja lento.' },
  dom_asist: { n: 'Dominadas asistidas con un pie en la silla', g: ['espalda'], g2: ['brazos'], img: '3019', barra: true,
    cue: 'Un pie apoyado en la silla; usa la pierna solo lo necesario. Pecho hacia la barra.' },
  dom_sup_neg: { n: 'Dominadas supinas negativas', g: ['espalda'], g2: ['brazos'], img: '1326', barra: true,
    cue: 'Palmas hacia ti. Sube con la silla y baja en 3-5 s.' },
  retracciones: { n: 'Retracciones escapulares colgado', g: ['espalda'], g2: ['hombros'], img: '0688', barra: true,
    cue: 'Colgado con brazos rectos, junta y baja las escápulas (el cuerpo sube 2-3 cm). Pausa 1 s.' },
  remo_mochila: { n: 'Remo con mochila a una mano', g: ['espalda'], g2: ['brazos', 'hombros'], img: '0292', peso: true, lado: true,
    cue: 'Mano y rodilla en la silla, espalda plana. Lleva la mochila hacia la cadera, baja en 2-3 s.' },
  remo_barra: { n: 'Remo invertido en barra baja', g: ['espalda'], g2: ['brazos', 'hombros'], img: '0499', barra: true,
    cue: 'Barra a la altura de la cadera, revisada antes de colgarte (carga el peso poco a poco). Cuerpo rígido, rodillas dobladas y pies apoyados; lleva el pecho a la barra y junta las escápulas. Más vertical = más fácil.' },
  remo_barra_horiz: { n: 'Remo invertido en barra baja, piernas rectas', g: ['espalda'], g2: ['brazos', 'hombros'], img: '0499', barra: true,
    cue: 'Igual que el remo en barra baja pero con las piernas estiradas (cuerpo más horizontal). Siguiente paso: pies sobre la silla o 2 s de pausa arriba.' },
  flex_barra: { n: 'Flexiones inclinadas en barra baja', g: ['pecho'], g2: ['brazos', 'hombros'], img: '0493', barra: true,
    cue: 'Manos en la barra a la altura de la cadera, cuerpo recto, pecho a la barra. Barra más baja = más difícil.' },
  colgado_flex: { n: 'Colgado con brazos flexionados (barbilla sobre la barra)', tipo: 'tiempo', g: ['espalda'], g2: ['brazos'], img: '0652', alt: true, barra: true,
    cue: 'Sube con la silla, barbilla por encima de la barra y aguanta con el pecho cerca. Si no aguantas 5 s, hazlo con la barbilla a la altura de la barra. Nunca al fallo.' },
  elev_oblicuas_colgado: { n: 'Elevaciones de rodillas oblicuas colgado', g: ['abdomen'], img: '1761', barra: true, lado: true,
    cue: 'Colgado, sube las rodillas hacia un lado (hacia la axila) sin balanceo y baja en 2-3 s. Alterna lados.' },
  elev_piernas_colgado: { n: 'Elevaciones de piernas colgado', g: ['abdomen'], img: '0472', barra: true,
    cue: 'Colgado, sube las piernas estiradas hasta la horizontal enrollando la pelvis. Más difícil que las rodillas.' },
  pistol_asistida: { n: 'Sentadilla a una pierna asistida con la barra', g: ['piernas', 'gluteos'], img: '1759', alt: true, barra: true, lado: true,
    cue: 'Barra a la altura del pecho, agárrala solo para equilibrarte y ayudarte lo justo. Baja en 3 s sobre una pierna hasta donde controles. Para cuando la mochila ya no basta para las piernas.' },
  triceps_barra: { n: 'Extensión de tríceps en barra baja', g: ['brazos'], g2: ['pecho'], img: '1771', alt: true, barra: true,
    cue: 'Manos en la barra a la altura de la cadera, cuerpo recto inclinado. Dobla solo los codos llevando la frente bajo la barra y empuja para estirar. Menos estrés de hombro que los fondos en silla.' },
  remo_inv: { n: 'Remo invertido bajo la mesa (o remo con mochila)', g: ['espalda'], g2: ['brazos'], img: '0499',
    cue: 'Bajo una mesa firme, agarra el borde, cuerpo recto y lleva el pecho a la mesa. Si la mesa no es segura, haz remo con mochila.' },
  superman: { n: 'Superman', g: ['espalda'], g2: ['gluteos'], img: '3433', alt: true,
    cue: 'Boca abajo, eleva brazos, pecho y piernas 1-2 s y baja.' },
  fondos: { n: 'Fondos en silla', g: ['brazos', 'pecho'], g2: ['hombros'], img: '0129',
    cue: 'Manos en el borde de la silla, baja hasta ~90° de codo, hombros lejos de las orejas.' },
  plancha: { n: 'Plancha', tipo: 'tiempo', g: ['abdomen'], g2: ['hombros'], img: '2135', alt: true,
    cue: 'Antebrazos o manos en el suelo, cuerpo recto, aprieta abdomen y glúteos. Respira.' },
  plancha_rkc: { n: 'Plancha RKC (palanca larga)', tipo: 'tiempo', g: ['abdomen'], g2: ['hombros', 'gluteos'], img: '2135', alt: true,
    cue: 'Codos un poco por delante de los hombros, aprieta glúteos y mete la pelvis (retroversión), tira de los codos hacia los pies. Mucho más dura que la plancha normal: 10-30 s bastan.' },
  plancha_lat: { n: 'Plancha lateral', tipo: 'tiempo', g: ['abdomen'], g2: ['hombros'], img: '0705', lado: true,
    cue: 'Codo bajo el hombro, cadera alta y en línea.' },
  sentadilla: { n: 'Sentadilla con mochila bajando en 3 s', g: ['piernas'], g2: ['gluteos'], img: '0413', alt: true, peso: true,
    cue: 'Mochila en la espalda o al pecho. Baja en 3 s, rodillas siguiendo la punta del pie.' },
  sentadilla_c: { n: 'Sentadillas', g: ['piernas'], g2: ['gluteos'], img: '0413', alt: true, cue: 'Sentadilla controlada.' },
  bulgara: { n: 'Sentadilla búlgara con pie en la silla', g: ['piernas', 'gluteos'], img: '0410', peso: true, lado: true,
    cue: 'Pie trasero sobre la silla. Baja recto hasta casi tocar el suelo con la rodilla.' },
  pm_una: { n: 'Peso muerto a una pierna con mochila', g: ['gluteos', 'piernas'], g2: ['espalda'], img: '1757', peso: true, lado: true,
    cue: 'Bisagra de cadera con espalda recta; la pierna libre sube atrás. Baja en 2-3 s.' },
  puente: { n: 'Puente de glúteo (dos piernas)', g: ['gluteos'], g2: ['piernas'], img: '3645', alt: true,
    cue: 'Boca arriba, pies apoyados a la anchura de la cadera, empuja con los talones y aprieta glúteos 1-2 s arriba. Para hacerlo más duro: mochila sobre la cadera.' },
  puente_una: { n: 'Puente de glúteo a una pierna', g: ['gluteos'], g2: ['piernas'], img: '3645', lado: true,
    cue: 'Talón apoyado, empuja la cadera arriba y aprieta el glúteo 1 s.' },
  elev_rod_colgado: { n: 'Elevaciones de rodillas colgado', g: ['abdomen'], img: '0011', alt: true, barra: true,
    sinBarra: 'elev_piernas',
    cue: 'Colgado de la barra, sube las rodillas al pecho sin balanceo. Sin barra: reverse crunch o elevaciones de piernas acostado.' },
  elev_piernas: { n: 'Elevaciones de piernas acostado (o reverse crunch)', g: ['abdomen'], img: '0620',
    cue: 'Zona lumbar pegada al suelo. Sube las piernas y baja en 2-3 s.' },
  dead_bug: { n: 'Dead bug', g: ['abdomen'], img: '0276', lado: true,
    cue: 'Boca arriba, brazos y rodillas arriba. Extiende brazo y pierna contrarios sin despegar la zona lumbar.' },
  hollow: { n: 'Hollow hold', tipo: 'tiempo', g: ['abdomen'], img: '0459', alt: true,
    cue: 'Boca arriba, lumbar pegada al suelo, hombros y piernas ligeramente elevados.' },
  intervalos: { n: 'Intervalos sin saltos 30 s / 30 s', tipo: 'intervalos', g: ['piernas'], g2: ['abdomen'], img: '0630', alt: true,
    cue: '10 min sin saltar, con los pies siempre en el suelo: 30 s rápido y 30 s suave (marcha en el sitio). Los bloques rápidos rotan: rodillas altas marchando, sentadillas rápidas sin saltar, escaladores lentos, boxeo al aire y burpee caminado (sin salto).' },
  caminata: { n: 'Caminata 25-30 min', tipo: 'cardio', g: ['piernas'], img: null, cue: 'Ritmo cómodo, puedes hablar.' }
};

// Sesiones base. s = series, r = [min,max] reps (o segundos si tipo tiempo), d = descanso (s)
const SESIONES = {
  TA: { n: 'Torso A', corto: 'TA', items: [
    { e: 'calentamiento' },
    { e: 'flex_neg3', s: 4, r: [4, 6], d: 90 },
    { e: 'dom_neg5', s: 4, r: [3, 3], d: 90 },
    { e: 'flex_manos_silla', s: 3, r: [10, 15], d: 90 },
    { e: 'remo_mochila', s: 3, r: [10, 12], d: 60 },
    { e: 'fondos', s: 3, r: [12, 20], d: 60 },
    { e: 'plancha', s: 2, r: [40, 40], d: 60 }
  ] },
  TB: { n: 'Torso B', corto: 'TB', items: [
    { e: 'calentamiento' },
    { e: 'dom_asist', s: 4, r: [5, 8], d: 90 },
    { e: 'dom_sup_neg', s: 3, r: [3, 3], d: 90 },
    { e: 'retracciones', s: 3, r: [8, 10], d: 60 },
    { e: 'flex_pausa', s: 3, r: [4, 6], d: 90 },
    { e: 'remo_inv', s: 3, r: [10, 12], d: 60 },
    { e: 'pike', s: 3, r: [5, 8], d: 90 }
  ] },
  PA: { n: 'Piernas + abdomen', corto: 'PA', items: [
    { e: 'calentamiento' },
    { e: 'sentadilla', s: 4, r: [12, 15], d: 60 },
    { e: 'bulgara', s: 3, r: [8, 12], d: 60 },
    { e: 'pm_una', s: 3, r: [10, 10], d: 60 },
    { e: 'puente_una', s: 3, r: [12, 12], d: 60 },
    { e: 'elev_rod_colgado', s: 3, r: [8, 12], d: 60 },
    { e: 'dead_bug', s: 3, r: [10, 10], d: 60 },
    { e: 'plancha_lat', s: 2, r: [30, 30], d: 60 }
  ] },
  CC: { n: 'Circuito cuerpo completo', corto: 'CC', circuito: true, items: [
    { e: 'calentamiento' },
    { e: 'flex', s: 4, r: [5, 5], d: 0, nota: 'Vuelta: pasa al siguiente sin descanso. Deja 3+ en reserva (ayer fue torso).' },
    { e: 'dom_neg', s: 4, r: [2, 2], d: 0, nota: 'Deja 3+ en reserva: el torso del viernes fue hace 24 h.' },
    { e: 'sentadilla_c', s: 4, r: [15, 15], d: 0 },
    { e: 'remo_mochila', s: 4, r: [10, 10], d: 0, nota: 'Deja 3+ en reserva.' },
    { e: 'fondos', s: 4, r: [12, 12], d: 0, nota: 'Deja 3+ en reserva.' },
    { e: 'hollow', s: 4, r: [30, 30], d: 120, nota: '2 min de descanso entre vueltas' },
    { e: 'intervalos', s: 1, r: [10, 10], d: 0 }
  ] },
  DE: { n: 'Descanso', corto: 'DE', items: [] }
};

const PLAN = {
  inicio: '2026-12-14',
  fin: '2027-02-11',
  barra: '2026-12-16', // llegó la barra (miércoles 16 dic)
  barraVariada: '2026-12-17', // más ejercicios de barra (alta y baja) en Torso A/B y Piernas
  meta: 'Bajar grasa y ganar músculo hasta el 11 de febrero de 2027. Prioridad: espalda, pecho y abdomen. 6 días, 45-60 min.',
  fases: [
    { id: 'base', n: 'Base', desde: '2026-12-14', hasta: '2027-01-03', color: '#3b82f6' },
    { id: 'volumen', n: 'Volumen', desde: '2027-01-04', hasta: '2027-01-24', color: '#a855f7',
      desc: '+1 serie en los ejercicios 1 y 2 de torso; las negativas de Torso A pasan a asistidas.' },
    { id: 'intensidad', n: 'Intensidad', desde: '2027-01-25', hasta: '2027-02-11', color: '#ef4444',
      desc: 'Flexiones con pies en la silla, primera serie de dominadas sin ayuda, más peso en la mochila.' }
  ],
  reglas: [
    'Calentamiento de 5-8 min.',
    'Termina cada serie con 1-2 repeticiones en reserva.',
    'Baja en 2-3 s.',
    'Descanso 90 s en flexiones y dominadas, 60 s en lo demás.',
    'Progresión: al completar el máximo de repeticiones en todas las series, +1 repetición por serie, menos ayuda de la silla o +1-2 kg en la mochila.',
    'Sin barra (antes del miércoles 16 dic, cuando llegó): dominadas y colgados se cambian por remo con mochila a una mano 4x10-12 y superman 3x12.',
    'Descanso: dormir 8-10 h. El domingo, descanso total.'
  ],
  // Tests de máximo (domingos y día final)
  // Tests de máximos cada 2 semanas, al inicio de la sesión (guía de revisión)
  tests: ['2026-12-28', '2027-01-18', '2027-02-01', '2027-02-11'],
  // Descarga planificada (semana 5): mismas variantes y carga, ~la mitad de series, RIR 3-4
  descargas: [{ desde: '2027-01-11', hasta: '2027-01-17' }],
  // Lunes..Domingo (getDay: 0=domingo)
  semana: { 1: 'TA', 2: 'PA', 3: 'TB', 4: 'PA', 5: 'VIERNES', 6: 'CC', 0: 'DE' },
  pruebas: [
    { k: 'flexiones', n: 'Flexiones seguidas', u: 'reps', inicio: '6-8', ini: 8, meta: 15, bueno: 12 },
    { k: 'dominadas', n: 'Dominadas seguidas', u: 'reps', inicio: '1-2', ini: 2, meta: 6, metaTxt: '5-6', bueno: 4, buenoTxt: '3-5' },
    { k: 'plancha', n: 'Plancha', u: 's', inicio: '45 s', ini: 45, meta: 90, bueno: 75 },
    { k: 'fondos', n: 'Fondos en silla', u: 'reps', inicio: '20-30', ini: 30, meta: null },
    { k: 'sentadillas', n: 'Sentadillas', u: 'reps', inicio: '20-30', ini: 30, meta: null }
  ]
};

// Escaleras de variantes (de más fácil a más difícil). criterio = cuándo pasar al siguiente escalón.
const ESCALERAS = {
  tiron: { n: 'Tirón vertical (barra alta)', pasos: ['colgado', 'retracciones', 'colgado_flex', 'dom_neg5', 'dom_asist', 'dominada'],
    criterio: 'Pasa al siguiente cuando hagas el máximo del rango en todas las series con 1-2 en reserva, en dos sesiones seguidas.' },
  remo: { n: 'Remo (barra baja)', pasos: ['remo_inv', 'remo_barra', 'remo_barra_horiz'],
    criterio: 'Pasa al siguiente con 3×12 limpias y 1-2 en reserva. Después: pies en la silla o 2 s de pausa arriba.' },
  gluteo: { n: 'Puente de glúteo', pasos: ['puente', 'puente_una'],
    criterio: 'Pasa a una pierna cuando hagas 3×15 limpias con las dos; vuelve a dos piernas si a una no llegas a 8.' },
  inclinadas: { n: 'Flexiones inclinadas', pasos: ['flex_barra', 'flex'],
    criterio: 'Baja la barra un agujero cada vez que hagas 3×15; cuando esté a la altura de la rodilla, pasa al suelo.' },
  triceps: { n: 'Tríceps', pasos: ['triceps_barra', 'fondos'],
    criterio: 'Si los fondos molestan en la parte delantera del hombro, usa la extensión en barra.' },
  empuje: { n: 'Empuje (pecho)', pasos: ['flex_mesa', 'flex_manos_silla', 'flex', 'flex_pausa', 'flex_pies_silla', 'pike'],
    criterio: 'Pasa al siguiente con 3 series de 12 limpias (o el máximo del rango) y 1-2 en reserva.' },
  core: { n: 'Core (abdomen)', pasos: ['dead_bug', 'plancha', 'plancha_rkc', 'plancha_lat', 'hollow', 'elev_piernas', 'elev_rod_colgado', 'elev_oblicuas_colgado', 'elev_piernas_colgado'],
    criterio: 'Pasa al siguiente cuando completes todas las series sin perder la postura (zona lumbar estable).' },
  piernas: { n: 'Piernas', pasos: ['sentadilla_c', 'sentadilla', 'bulgara', 'pistol_asistida'],
    criterio: 'Pasa al siguiente cuando hagas el máximo del rango con buena técnica y 1-2 en reserva.' }
};
// Ejercicios que equivalen a un escalón
const EQUIV = { flex_neg3: 'flex', dom_neg: 'dom_neg5', dom_sup_neg: 'dom_neg5', superman: null, remo_mochila: 'remo_barra', flex_manos_silla: 'flex_barra' };

// Bloques rápidos de los intervalos (sin impacto)
const INTERVALOS_SIN_SALTO = [
  { n: 'Rodillas altas marchando', c: 'Marcha en el sitio subiendo rodillas a la cadera y braceando rápido. Sin saltar.' },
  { n: 'Sentadillas rápidas', c: 'Sentadillas a ritmo alto sin despegar los pies del suelo.' },
  { n: 'Escaladores lentos', c: 'Posición de flexión, lleva una rodilla al pecho y luego la otra, pisando en silencio.' },
  { n: 'Boxeo al aire', c: 'Golpes rápidos con los dos brazos, rodillas un poco flexionadas, moviendo los pies sin saltar.' },
  { n: 'Burpee caminado', c: 'Agáchate, apoya las manos, lleva los pies atrás de uno en uno, vuelve igual y ponte de pie. Sin salto.' }
];

const SEGURIDAD = [
  'Dolor agudo o en una articulación (hombro, codo, muñeca, rodilla, espalda) no son agujetas: para el ejercicio.',
  'Dolor que dura más de 2-3 días, que empeora o que no te deja dormir: descansa y habla con un adulto o un médico.',
  'Mareo, dolor en el pecho, falta de aire anormal, hormigueo o hinchazón: para y pide ayuda.',
  'Después de estar enfermo o lesionado, vuelve poco a poco (la mitad de series la primera semana).',
  'Las primeras veces con una variante nueva, si puedes, que un adulto mire tu técnica o grábate y compárate con la ilustración.',
  'Agujetas normales: molestia muscular difusa 1-2 días después. Se puede entrenar suave.'
];

const PERFIL_INICIAL = {
  nombre: '', sexo: 'h', edad: null, altura: null, peso: null, cuello: null, cintura: null,
  basalManual: null, actividad: 1.55
};

// Historial inicial vacío: los datos personales se cargan con «Importar» en Perfil.
function historialInicial() { return {}; }

const CREDITO_IMAGENES = {
  aviso: '© Gym visual — https://gymvisual.com/',
  url: 'https://gymvisual.com/',
  terminos: 'https://gymvisual.com/content/3-terms-and-conditions-of-use',
  fuente: 'https://github.com/hasaneyldrm/exercises-dataset'
};
