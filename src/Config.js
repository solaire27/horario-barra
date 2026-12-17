/**
 * Config.js — datos fijos del generador de horarios.
 * Lo que cambia seguido (plantillas, demanda, opciones de part-time)
 * NO está aquí: vive en hojas de la planilla para editarlo sin tocar código.
 */
const CONFIG = {
  // Orden de las filas en cada bloque semanal (igual que tu planilla).
  // tipo 'full' = rota con plantillas; tipo 'part' = rellena huecos.
  // maxPlanilla = horas de contrato (como tu columna de suma). Pasarse es un AVISO de horas extra, no un error.
  personas: [
    { nombre: 'Matias', tipo: 'part', maxPlanilla: 16 },
    { nombre: 'Maria', tipo: 'part', maxPlanilla: 21.5 },
    { nombre: 'Nicolas', tipo: 'full', maxTrabajadas: 42 },
    { nombre: 'Evandro', tipo: 'full', maxTrabajadas: 42 },
    { nombre: 'Javi', tipo: 'full', maxTrabajadas: 42 },
  ],

  // Rotación AM de 3 semanas: el lunes ancla es una semana tipo 'A'.
  // A = Evandro AM, B = Javi AM, C = Nicolas AM (16-nov-2026 fue A).
  // Solo se usa si no se encuentran publicadas las 2 semanas anteriores:
  // lo normal es que vaya AM quien estuvo PM las últimas 2 semanas.
  anclaRotacion: { anio: 2026, mes: 11, dia: 16 },
  ciclo: ['A', 'B', 'C'],
  amPorTipo: { A: 'Evandro', B: 'Javi', C: 'Nicolas' },

  // Equipos del domingo: se alternan TODAS las semanas.
  // E = Evandro + Matias + Maria (Cote), N = Maria (Cote) + Nicolas + Javi.
  // La semana del lunes 23-nov-2026 fue E.
  equiposDomingo: {
    E: ['Evandro', 'Matias', 'Maria'],
    N: ['Maria', 'Nicolas', 'Javi'],
  },
  anclaDomingo: { anio: 2026, mes: 11, dia: 23 },
  cicloDomingo: ['E', 'N'],

  colacionMin: 30,          // se descuenta de cada turno para "horas trabajadas"
  maxTrabajadasDia: 10,     // tope diario (Código del Trabajo, art. 28)
  maxDiasFull: 6,
  corteAM: '14:00',         // turno que empieza antes de esto cuenta como AM
  traslapeMin: 60,          // minutos de traslape si hay 1 AM + 1 PM
  diasSinReglaTraslape: [3], // 3 = jueves (0 = lunes)
  diasReglaMedianoche: [3, 4, 5, 6], // jue-dom: si mañana es 'libre', salir a las 00:00 máx.
  // Si un día ya hay esta cantidad de full time de noche, un part-time va AM
  // (y si trabajan dos part-time, uno AM y otro de noche).
  fullNocheParaPartAM: 2,
  inicioMaxPartAM: '12:00', // un part-time cuenta como AM solo si entra a esta hora o antes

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
    // "Semana" = tipo AM + equipo del domingo. Cada una sale de una semana real:
    plantillas: [
      // A-E: Evandro AM, domingo Evandro (adaptada del 3-ago con los días libres actuales)
      ['A-E', 'Nicolas', '10:00-19:00', 'libre', '17:00-02:00', '17:00-02:00', '17:30-02:30', '15:30-00:00', 'libre'],
      ['A-E', 'Evandro', 'libre', '10:00-18:00', '10:00-18:00', '10:00-17:30', '10:00-17:00', '10:00-17:00', '10:00-17:30'],
      ['A-E', 'Javi', '16:00-01:00', '16:00-01:00', 'libre', '17:00-02:00', '17:30-02:30', '15:30-00:00', 'libre'],
      // A-N: Evandro AM, domingo Nico + Javi (16-nov)
      ['A-N', 'Nicolas', '10:00-18:00', 'libre', '18:00-02:00', '19:30-02:00', '19:30-02:30', '10:00-18:00', '14:00-21:30'],
      ['A-N', 'Evandro', 'libre', '10:00-19:00', '10:00-19:00', '10:00-19:00', '10:00-19:00', '10:00-18:30', 'libre'],
      ['A-N', 'Javi', '17:00-01:00', '17:00-01:00', 'libre', '19:00-02:00', '19:00-02:30', '19:00-02:30', '17:00-00:00'],
      // B-E: Javi AM todos sus días, domingo Evandro (23-nov, con tu cambio del jueves)
      ['B-E', 'Nicolas', '17:00-01:00', 'libre', '10:00-19:00', '17:00-02:00', '17:00-02:30', '15:00-00:00', 'libre'],
      ['B-E', 'Evandro', 'libre', '17:00-01:00', '18:00-02:00', '19:00-02:00', '19:00-02:30', '19:00-02:30', '17:00-00:00'],
      ['B-E', 'Javi', '10:00-19:00', '10:00-19:00', 'libre', '10:00-19:00', '10:00-19:00', '10:00-18:30', 'libre'],
      // B-N: Javi AM los 6 días que trabaja, domingo Nico + Javi (armada con el patrón AM de 6 días)
      ['B-N', 'Nicolas', '17:00-01:00', 'libre', '10:00-18:00', '19:00-02:00', '19:30-02:30', '19:00-02:30', '14:00-21:30'],
      ['B-N', 'Evandro', 'libre', '16:30-01:00', '17:00-02:00', '17:00-02:00', '17:30-02:30', '15:00-00:00', 'libre'],
      ['B-N', 'Javi', '10:00-18:00', '10:00-18:00', 'libre', '10:00-18:00', '10:00-17:00', '10:00-17:00', '10:00-17:00'],
      // C-E: Nicolas AM, domingo Evandro (9-nov)
      ['C-E', 'Nicolas', '10:00-19:30', 'libre', '10:00-19:30', '10:00-19:30', '10:00-19:00', '10:00-17:00', 'libre'],
      ['C-E', 'Evandro', 'libre', '10:00-18:00', '18:00-02:00', '19:00-02:00', '19:00-02:30', '19:00-02:30', '14:30-21:30'],
      ['C-E', 'Javi', '16:30-01:00', '16:30-01:00', 'libre', '17:00-02:00', '10:00-19:30', '15:00-00:00', 'libre'],
      // C-N: Nicolas AM, domingo Nico + Javi (21-sep)
      ['C-N', 'Nicolas', '10:00-18:00', 'libre', '10:00-18:00', '10:00-18:00', '10:00-17:00', '10:00-17:00', '10:00-17:00'],
      ['C-N', 'Evandro', 'libre', '16:00-01:00', '17:00-02:00', '17:00-02:00', '17:00-02:30', '16:00-00:00', 'libre'],
      ['C-N', 'Javi', '17:00-01:00', '10:00-17:30', 'libre', '19:00-02:00', '19:00-02:30', '19:00-02:30', '14:00-21:30'],
    ],
    partTime: [
      // Persona, días posibles, días por semana, días obligatorios, opciones de turno (en orden de preferencia).
      // El domingo NO se decide aquí: lo decide el equipo del domingo de esa semana.
      ['Matias', 'V,S,D', 2, 'V', '18:00-02:00, 10:00-18:00, 13:30-21:30, 16:00-00:00'],
      ['Maria', 'V,S,D', 3, 'V,S,D', '10:30-17:30, 10:00-17:00, 10:00-17:30, 12:00-19:00, 17:00-00:00, 19:00-02:30, 13:30-21:00'],
    ],
    demanda: [
      // Día, inicio cobertura, cierre, mínimo de personas por rango
      ['lunes', '10:00', '01:00', '10:00-01:00=1'],
      ['martes', '10:00', '01:00', '10:00-01:00=1'],
      ['miercoles', '10:00', '02:00', '10:00-02:00=1'],
      ['jueves', '10:00', '02:00', '10:00-02:00=1; 19:30-02:00=2'],
      ['viernes', '10:00', '02:30', '10:00-02:30=1; 10:30-17:00=2; 19:00-00:00=3; 00:00-02:30=2'],
      ['sabado', '10:00', '02:30', '10:00-02:30=1; 19:00-02:30=2; 19:00-00:00=3'],
      ['domingo', '10:00', '00:00', '10:00-00:00=1; 14:00-21:30=2'],
    ],
  },
};

if (typeof module !== 'undefined') module.exports = { CONFIG };
