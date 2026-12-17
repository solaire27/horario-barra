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

test('el equipo del domingo se alterna cada semana desde el 23-nov-2026', () => {
  assert.equal(L.equipoDomingo(2026, 11, 23, CONFIG), 'E');
  assert.equal(L.equipoDomingo(2026, 11, 30, CONFIG), 'N');
  assert.equal(L.equipoDomingo(2026, 12, 7, CONFIG), 'E');
  assert.equal(L.equipoDomingo(2026, 12, 14, CONFIG), 'N');
  assert.equal(L.equipoDomingo(2026, 11, 16, CONFIG), 'N'); // también hacia atrás
});

test('generarSemana usa la plantilla tipo AM + equipo del domingo', () => {
  const r = L.generarSemana({ anio: 2026, mes: 12, dia: 14 }, CONFIG, plantillas, partTime, demanda);
  assert.equal(r.clave, 'B-N');
  assert.deepEqual(r.grilla[fila('Javi')], plantillas['B-N'].javi);
});

test('el domingo trabaja exactamente el equipo que toca', () => {
  for (let k = 0; k < 6; k++) {
    const lunes = new Date(Date.UTC(2026, 10, 16 + 7 * k));
    const f = { anio: lunes.getUTCFullYear(), mes: lunes.getUTCMonth() + 1, dia: lunes.getUTCDate() };
    const r = L.generarSemana(f, CONFIG, plantillas, partTime, demanda);
    const trabajan = CONFIG.personas.filter((p, i) => L.parseTurno(r.grilla[i][6])).map((p) => p.nombre).sort();
    assert.deepEqual(trabajan, CONFIG.equiposDomingo[r.equipo].slice().sort(), 'semana del ' + f.dia + '/' + f.mes);
  }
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

test('las 6 combinaciones de plantilla generan semanas sin errores', () => {
  const claves = new Set();
  for (let k = 0; k < 6; k++) {
    const lunes = new Date(Date.UTC(2026, 10, 16 + 7 * k));
    const f = { anio: lunes.getUTCFullYear(), mes: lunes.getUTCMonth() + 1, dia: lunes.getUTCDate() };
    const r = L.generarSemana(f, CONFIG, plantillas, partTime, demanda);
    claves.add(r.clave);
    const errores = L.revisarSemana(r.grilla, CONFIG, demanda, {}, r.equipo).filter((p) => p.nivel === 'error');
    assert.deepEqual(errores, [], 'semana ' + r.clave);
  }
  assert.equal(claves.size, 6);
});

test('revisar marca el domingo según el equipo', () => {
  const g = semanaVacia();
  g[fila('Maria')][6] = '10:00-17:00';
  g[fila('Nicolas')][6] = '14:00-21:30';
  g[fila('Matias')][6] = '13:30-21:30'; // no es su domingo: extra
  const p = L.revisarSemana(g, CONFIG, demanda, {}, 'N').filter((x) => x.msg.includes('le toca') || x.msg.includes('no es su domingo'));
  assert.ok(p.some((x) => x.nivel === 'error' && x.msg.includes('le toca a Javi')));
  assert.ok(p.some((x) => x.nivel === 'aviso' && x.msg.includes('Matias trabaja, pero no es su domingo')));
  assert.equal(p.filter((x) => x.nivel === 'error').length, 1);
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

test('horas sobre el contrato de un part-time son aviso de extra, no error', () => {
  const g = semanaVacia();
  g[fila('Matias')][4] = '18:00-02:00';
  g[fila('Matias')][5] = '18:00-02:00';
  g[fila('Matias')][6] = '13:30-21:30';
  const p = L.revisarSemana(g, CONFIG, demanda, {}).filter((x) => x.fila === fila('Matias'));
  assert.ok(p.some((x) => x.nivel === 'aviso' && x.msg.includes('8 h extra sobre su contrato de 16 h')));
  assert.ok(!p.some((x) => x.nivel === 'error'));
});

test('revisar marca textos que no son turno', () => {
  const g = semanaVacia();
  g[fila('Matias')][4] = '18:00 a 02:00';
  const p = L.revisarSemana(g, CONFIG, demanda, {});
  assert.ok(p.some((x) => x.nivel === 'error' && x.msg.includes('no es un turno válido')));
});

// --- Tarea 3: quién va AM según las 2 semanas anteriores ---

// Semanas reales publicadas: 30-nov (Nicolas AM) y 7-dic (Evandro AM).
const sem30nov = {
  nicolas: ['10:00-18:00', 'libre', '10:00-18:00', '10:00-18:00', '10:00-17:00', '10:00-17:00', '10:00-17:00'],
  evandro: ['libre', '10:00-19:00', '17:00-01:00', '17:00-02:00', '14:30-00:00', '10:00-19:00', 'libre'],
  javi: ['17:00-01:00', '17:00-01:00', 'libre', '19:00-02:00', '19:00-02:30', '19:00-02:30', '14:30-21:30'],
};
const sem7dic = {
  nicolas: ['10:00-19:00', 'libre', '16:30-01:00', '15:00-00:00', 'compensado', '15:00-00:00', 'libre'],
  evandro: ['libre', '10:00-18:00', '10:00-18:00', '10:00-18:00', '10:00-17:00', 'compensado', '10:00-17:00'],
  javi: ['16:00-01:00', '16:00-01:00', 'libre', '17:00-02:00', '15:00-00:00', '10:00-18:30', 'libre'],
};

test('va AM quien estuvo PM las 2 semanas anteriores', () => {
  assert.equal(L.quienVaAM([sem7dic, sem30nov], CONFIG), 'Javi');
});

test('sin las 2 semanas anteriores se usa el calendario', () => {
  assert.equal(L.quienVaAM([sem7dic, null], CONFIG), null);
  const r = L.generarSemana({ anio: 2026, mes: 12, dia: 14 }, CONFIG, plantillas, partTime, demanda, [sem7dic, null]);
  assert.deepEqual(r.am, { nombre: 'Javi', fuente: 'calendario' });
});

test('el historial manda por sobre el calendario', () => {
  // Calendario dice Javi (B), pero el historial dice que Evandro lleva 2 semanas PM.
  const evandroPM = ['libre', '17:00-01:00', '17:00-01:00', '19:00-02:00', '19:00-02:30', '19:00-02:30', '17:00-00:00'];
  const javiAM = ['10:00-19:00', '10:00-19:00', 'libre', '10:00-19:00', '10:00-19:00', '10:00-18:30', 'libre'];
  const nicoAM = sem30nov.nicolas;
  const previas = [
    { nicolas: sem30nov.javi, evandro: evandroPM, javi: javiAM },
    { nicolas: nicoAM, evandro: evandroPM, javi: sem30nov.javi },
  ];
  const r = L.generarSemana({ anio: 2026, mes: 12, dia: 14 }, CONFIG, plantillas, partTime, demanda, previas);
  assert.equal(r.am.nombre, 'Evandro');
  assert.equal(r.am.fuente, 'historial');
  assert.equal(r.clave, 'A-N');
});

test('en cada plantilla, quien va AM tiene TODOS sus días AM', () => {
  for (const tipo of Object.keys(CONFIG.amPorTipo)) {
    for (const equipo of CONFIG.cicloDomingo) {
      const fila = plantillas[tipo + '-' + equipo][CONFIG.amPorTipo[tipo].toLowerCase()];
      const c = L.conteoAM(fila, CONFIG);
      assert.equal(c.am, c.trabajados, tipo + '-' + equipo + ': ' + c.am + ' de ' + c.trabajados + ' días AM');
    }
  }
});

test('revisar marca si quien va AM tiene pocos días AM o alguien entra antes de las 10:00', () => {
  const g = semanaVacia();
  g[fila('Javi')] = ['17:30-01:00', '09:00-17:00', 'libre', '19:00-02:00', '19:00-02:30', '10:00-18:00', '10:00-17:00'];
  const p = L.revisarSemana(g, CONFIG, demanda, {}, null, 'Javi').filter((x) => x.nivel === 'error' && x.fila === fila('Javi'));
  assert.ok(p.some((x) => x.msg.includes('Javi va AM esta semana, pero solo tiene 3 de 6 días AM')));
  assert.ok(p.some((x) => x.msg.includes('entra a las 09:00, antes del inicio (10:00)')));
});

test('revisar avisa si quien va AM tiene un día suelto en PM', () => {
  const g = semanaVacia();
  g[fila('Javi')] = ['10:00-19:00', '10:00-19:00', 'libre', '17:00-02:00', '10:00-19:00', '10:00-18:30', 'libre'];
  const p = L.revisarSemana(g, CONFIG, demanda, {}, null, 'Javi').filter((x) => x.fila === fila('Javi') && x.msg.includes('entra PM'));
  assert.equal(p.length, 1);
  assert.equal(p[0].nivel, 'aviso');
  assert.equal(p[0].dia, 3);
});

// --- Miércoles hasta las 02:00 y reparto de part-time ---

test('el miércoles la barra queda cubierta hasta las 02:00 en las 6 plantillas', () => {
  assert.equal(demanda[2].fin, 26 * 60);
  for (const clave of Object.keys(plantillas)) {
    const fines = Object.values(plantillas[clave]).map((f) => L.parseTurno(f[2])).filter(Boolean).map((t) => t.fin);
    assert.ok(Math.max(...fines) >= 26 * 60, clave + ': nadie cierra el miércoles a las 02:00');
  }
});

test('con 2 full time de noche, el part-time va AM (sábado 26-dic)', () => {
  const r = L.generarSemana({ anio: 2026, mes: 12, dia: 21 }, CONFIG, plantillas, partTime, demanda);
  assert.equal(r.clave, 'C-E');
  const maria = L.parseTurno(r.grilla[fila('Maria')][5]);
  assert.ok(maria && maria.ini <= 12 * 60, 'Maria el sábado: ' + r.grilla[fila('Maria')][5]);
});

test('fallasRepartoPart: todos de noche o todos AM con 2 part-time es falla', () => {
  const t = L.parseTurno;
  const fullNoche = [t('10:00-17:00'), t('19:00-02:30'), t('15:00-00:00')];
  assert.equal(L.fallasRepartoPart(fullNoche, [t('19:00-02:30')], CONFIG), 1);
  assert.equal(L.fallasRepartoPart(fullNoche, [t('13:30-21:00')], CONFIG), 1); // 13:30 no cuenta como AM
  assert.equal(L.fallasRepartoPart(fullNoche, [t('10:30-17:30')], CONFIG), 0);
  assert.equal(L.fallasRepartoPart(fullNoche, [t('10:30-17:30'), t('10:00-18:00')], CONFIG), 1);
  assert.equal(L.fallasRepartoPart(fullNoche, [t('10:30-17:30'), t('18:00-02:00')], CONFIG), 0);
  // Con 1 solo full time de noche no aplica.
  assert.equal(L.fallasRepartoPart([t('10:00-19:00'), t('19:00-02:30')], [t('19:00-02:30')], CONFIG), 0);
});

test('revisar avisa cuando el reparto de part-time no se cumple', () => {
  const g = semanaVacia();
  g[fila('Nicolas')][5] = '10:00-17:00';
  g[fila('Evandro')][5] = '19:00-02:30';
  g[fila('Javi')][5] = '15:00-00:00';
  g[fila('Maria')][5] = '19:00-02:30';
  const p = L.revisarSemana(g, CONFIG, demanda, {}).filter((x) => x.msg.includes('un part-time debería ir AM'));
  assert.equal(p.length, 1);
  assert.equal(p[0].nivel, 'aviso');
  assert.equal(p[0].dia, 5);
});
