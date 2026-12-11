/**
 * Config.js — datos fijos del generador de horarios.
 * Lo que cambia seguido (plantillas, demanda, opciones de part-time)
 * NO está aquí: vive en hojas de la planilla para editarlo sin tocar código.
 */
const CONFIG = {
  // Orden de las filas en cada bloque semanal (igual que tu planilla).
  // tipo 'full' = rota con plantillas A/B/C; tipo 'part' = rellena huecos.
  personas: [
    { nombre: 'Matias', tipo: 'part', maxPlanilla: 16 },
    { nombre: 'Maria', tipo: 'part', maxPlanilla: 21.5 },
    { nombre: 'Nicolas', tipo: 'full', maxTrabajadas: 42 },
    { nombre: 'Evandro', tipo: 'full', maxTrabajadas: 42 },
    { nombre: 'Javi', tipo: 'full', maxTrabajadas: 42 },
  ],

  // Rotación de 3 semanas: el lunes ancla es una semana tipo 'A'.
  // 16-nov-2026 = Evandro AM. Luego B (Javi AM) y C (Nicolas AM).
  anclaRotacion: { anio: 2026, mes: 11, dia: 16 },
  ciclo: ['A', 'B', 'C'],

  colacionMin: 30,          // se descuenta de cada turno para "horas trabajadas"
  maxTrabajadasDia: 10,     // tope diario (Código del Trabajo, art. 28)
  maxDiasFull: 6,
  corteAM: '14:00',         // turno que empieza antes de esto cuenta como AM
  traslapeMin: 60,          // minutos de traslape si hay 1 AM + 1 PM
  diasSinReglaTraslape: [3], // 3 = jueves (0 = lunes)
  diasReglaMedianoche: [3, 4, 5, 6], // jue-dom: si mañana es 'libre', salir a las 00:00 máx.

  // Textos válidos que no son turno.
  estados: ['no', 'libre', 'vacaciones', 'compensado', 'licencia', 'feriado'],

  hojas: {
    plantillas: 'Plantillas',
    partTime: 'Part-time',
    demanda: 'Demanda',
    borrador: 'Borrador',
  },

  // Valores iniciales para crear las hojas de configuración la primera vez.
  // Salen de tus semanas del 16, 23 y 30 de noviembre.
  semillas: {
    plantillas: [
      ['A', 'Nicolas', '10:00-18:00', 'libre', '17:00-01:00', '19:30-02:00', '19:30-02:30', '10:00-18:00', '14:00-21:30'],
      ['A', 'Evandro', 'libre', '10:00-19:00', '10:00-19:00', '10:00-19:00', '10:00-19:00', '10:00-18:30', 'libre'],
      ['A', 'Javi', '17:00-01:00', '17:00-01:00', 'libre', '19:00-02:00', '19:00-02:30', '19:00-02:30', '17:00-00:00'],
      ['B', 'Nicolas', '17:00-01:00', 'libre', '10:00-19:00', '17:00-02:00', '17:00-02:30', '15:00-00:00', 'libre'],
      ['B', 'Evandro', 'libre', '17:00-01:00', '17:00-01:00', '10:00-17:00', '19:00-02:30', '19:00-02:30', '17:00-00:00'],
      ['B', 'Javi', '10:00-19:00', '09:00-18:00', 'libre', '15:00-00:00', '09:00-18:00', '09:00-17:30', 'libre'],
      ['C', 'Nicolas', '10:00-18:00', 'libre', '10:00-18:00', '10:00-18:00', '10:00-17:00', '10:00-17:00', '10:00-17:00'],
      ['C', 'Evandro', 'libre', '10:00-19:00', '17:00-01:00', '17:00-02:00', '14:30-00:00', '10:00-19:00', 'libre'],
      ['C', 'Javi', '17:00-01:00', '17:00-01:00', 'libre', '19:00-02:00', '19:00-02:30', '19:00-02:30', '14:30-21:30'],
    ],
    partTime: [
      // Persona, días posibles, días por semana, días obligatorios, opciones de turno (en orden de preferencia)
      ['Matias', 'V,S,D', 2, 'V', '18:00-02:00, 10:00-18:00, 13:30-21:30, 16:00-00:00'],
      ['Maria', 'V,S,D', 3, 'V,S,D', '10:30-17:30, 10:00-17:00, 10:00-17:30, 12:00-19:00, 17:00-00:00, 19:00-02:30, 13:30-21:00'],
    ],
    demanda: [
      // Día, inicio cobertura, cierre, mínimo de personas por rango
      ['lunes', '10:00', '01:00', '10:00-01:00=1'],
      ['martes', '10:00', '01:00', '10:00-01:00=1'],
      ['miercoles', '10:00', '01:00', '10:00-01:00=1'],
      ['jueves', '10:00', '02:00', '10:00-02:00=1; 19:30-02:00=2'],
      ['viernes', '10:00', '02:30', '10:00-02:30=1; 10:30-17:00=2; 19:00-00:00=3; 00:00-02:30=2'],
      ['sabado', '10:00', '02:30', '10:00-02:30=1; 19:00-02:30=2; 19:00-00:00=3'],
      ['domingo', '10:00', '00:00', '10:00-00:00=1; 14:00-21:30=2'],
    ],
  },
};

if (typeof module !== 'undefined') module.exports = { CONFIG };