const test = require('node:test');
const assert = require('node:assert/strict');
const { CONFIG } = require('../src/Config.js');
const L = require('../src/Logica.js');

const plantillas = L.leerPlantillas(CONFIG.semillas.plantillas);
const partTime = L.leerPartTime(CONFIG.semillas.partTime);
const demanda = L.leerDemanda(CONFIG.semillas.demanda);
const fila = (nombre) => CONFIG.personas.findIndex((p) => p.nombre === nombre);
const semanaVacia = () => CONFIG.personas.map(() => ['no', 'no', 'no', 'no', 'no', 'no', 'no']);

test('parseTurno entiende turnos que cruzan la medianoche', () => {
  assert.deepEqual(L.parseTurno('17:00-02:30'), { ini: 1020, fin: 1590 });
  assert.deepEqual(L.parseTurno(' 10:00 - 18:00 '), { ini: 600, fin: 1080 });
  assert.equal(L.parseTurno('libre'), null);
  assert.equal(L.horasPlanilla(L.parseTurno('19:00-02:30')), 7.5);
});

test('la rotación sigue A, B, C desde el 16-nov-2026', () => {
  assert.equal(L.tipoSemana(2026, 11, 16, CONFIG), 'A');
  assert.equal(L.tipoSemana(2026, 11, 23, CONFIG), 'B');
  assert.equal(L.tipoSemana(2026, 11, 30, CONFIG), 'C');
  assert.equal(L.tipoSemana(2026, 12, 7, CONFIG), 'A');
  assert.equal(L.tipoSemana(2026, 11, 9, CONFIG), 'C'); // también hacia atrás
});

test('generarSemana pone a los full time según la plantilla del tipo', () => {
  const r = L.generarSemana({ anio: 2026, mes: 12, dia: 14 }, CONFIG, plantillas, partTime, demanda);
  assert.equal(r.tipo, 'B');
  assert.deepEqual(r.grilla[fila('Javi')], plantillas.B.javi);
});

test('los part-time no pasan su tope de horas ni trabajan fuera de sus días', () => {
  for (const dia of [16, 23, 30]) {
    const r = L.generarSemana({ anio: 2026, mes: 11, dia }, CONFIG, plantillas, partTime, demanda);
    for (const nombre of ['Maria', 'Matias']) {
      const p = CONFIG.personas[fila(nombre)];
      const turnos = r.grilla[fila(nombre)].map(L.parseTurno);
      const horas = turnos.filter(Boolean).reduce((s, t) => s + L.horasPlanilla(t), 0);
      assert.ok(horas <= p.maxPlanilla, nombre + ' tiene ' + horas + ' h');
      turnos.slice(0, 4).forEach((t) => assert.equal(t, null, nombre + ' trabaja de lunes a jueves'));
    }
    assert.equal(r.grilla[fila('Matias')].filter(L.parseTurno).length, 2);
    assert.equal(r.grilla[fila('Maria')].filter(L.parseTurno).length, 3);
  }
});

test('las semanas generadas con las plantillas iniciales no tienen errores', () => {
  for (const dia of [16, 23, 30]) {
    const r = L.generarSemana({ anio: 2026, mes: 11, dia }, CONFIG, plantillas, partTime, demanda);
    const errores = L.revisarSemana(r.grilla, CONFIG, demanda, {}).filter((p) => p.nivel === 'error');
    assert.deepEqual(errores, [], 'semana del ' + dia);
  }
});

test('revisar detecta la barra vacía', () => {
  const g = semanaVacia();
  g[fila('Nicolas')][0] = '10:00-17:00';
  g[fila('Javi')][0] = '17:30-01:00';
  const p = L.revisarSemana(g, CONFIG, demanda, {});
  assert.ok(p.some((x) => x.nivel === 'error' && x.msg.includes('barra vacía 17:00-17:30')));
});

test('revisar exige 1 hora de traslape con 1 AM y 1 PM, salvo el jueves', () => {
  const g = semanaVacia();
  g[fila('Nicolas')][0] = '10:00-17:30';
  g[fila('Javi')][0] = '17:00-01:00';
  g[fila('Nicolas')][3] = '10:00-17:30';
  g[fila('Javi')][3] = '17:00-02:00';
  const p = L.revisarSemana(g, CONFIG, demanda, {}).filter((x) => x.msg.includes('traslape'));
  assert.equal(p.length, 1);
  assert.equal(p[0].dia, 0);
});

test('revisar marca turnos de más de 10 h trabajadas', () => {
  const g = semanaVacia();
  g[fila('Evandro')][0] = '10:00-00:00';
  const p = L.revisarSemana(g, CONFIG, demanda, {});
  assert.ok(p.some((x) => x.nivel === 'error' && x.fila === fila('Evandro') && x.msg.includes('13.5 h trabajadas')));
});

test('regla de medianoche: de jueves en adelante, si mañana es libre sale a las 00:00', () => {
  const g = semanaVacia();
  g[fila('Javi')][4] = '19:00-02:30'; // viernes
  g[fila('Javi')][5] = 'libre';       // sábado libre -> error
  g[fila('Javi')][1] = '17:00-01:00'; // martes
  g[fila('Javi')][2] = 'libre';       // miércoles libre -> permitido
  g[fila('Nicolas')][6] = '17:00-01:00'; // domingo, lunes siguiente libre -> error
  const p = L.revisarSemana(g, CONFIG, demanda, { nicolas: 'libre' }).filter((x) => x.msg.includes('tiene libre'));
  assert.deepEqual(p.map((x) => [x.fila, x.dia]), [[fila('Nicolas'), 6], [fila('Javi'), 4]].sort((a, b) => a[0] - b[0]));
});

test('revisar marca a María sobre 21,5 h y textos raros', () => {
  const g = semanaVacia();
  g[fila('Maria')][4] = '10:00-17:30';
  g[fila('Maria')][5] = '10:00-17:30';
  g[fila('Maria')][6] = '10:00-17:30';
  g[fila('Matias')][4] = '18:00 a 02:00';
  const p = L.revisarSemana(g, CONFIG, demanda, {});
  assert.ok(p.some((x) => x.msg.includes('Maria: 22.5 h en la semana (máx 21.5)')));
  assert.ok(p.some((x) => x.msg.includes('no es un turno válido')));
});