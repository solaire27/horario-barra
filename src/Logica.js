/**
 * Logica.js — lógica pura (no usa SpreadsheetApp).
 * Por eso se puede probar en tu PC con Node: `npm test`.
 * Todas las horas se manejan en minutos desde las 00:00 del día del turno;
 * un turno que cruza la medianoche termina después de 1440 (ej. 02:30 = 1590).
 */
const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const LETRAS_DIA = { L: 0, M: 1, X: 2, J: 3, V: 4, S: 5, D: 6 };
const PASO = 15;          // resolución de la revisión: bloques de 15 min
const FIN_GRILLA = 1620;  // revisamos hasta las 03:00 del día siguiente

function pad2(n) { return (n < 10 ? '0' : '') + n; }

function aMinutos(hhmm) {
  const m = String(hhmm).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function aTexto(min) {
  const t = ((min % 1440) + 1440) % 1440;
  return pad2(Math.floor(t / 60)) + ':' + pad2(t % 60);
}

/** "17:00-02:30" -> {ini: 1020, fin: 1590}. Devuelve null si no es un turno. */
function parseTurno(texto) {
  if (typeof texto !== 'string') return null;
  const m = texto.trim().match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  let ini = Number(m[1]) * 60 + Number(m[2]);
  let fin = Number(m[3]) * 60 + Number(m[4]);
  if (ini < 360) { ini += 1440; fin += 1440; } // empieza de madrugada = día siguiente
  if (fin <= ini) fin += 1440;
  return { ini: ini, fin: fin };
}

function textoTurno(t) { return aTexto(t.ini) + '-' + aTexto(t.fin); }

function normalizar(texto) { return String(texto == null ? '' : texto).trim().toLowerCase(); }

function horasPlanilla(turno) { return (turno.fin - turno.ini) / 60; }

function horasTrabajadas(turno, config) {
  return horasPlanilla(turno) - config.colacionMin / 60;
}

/** Letra de la semana (A/B/C) según la rotación. Recibe año, mes (1-12), día del lunes. */
function tipoSemana(anio, mes, dia, config) {
  const a = config.anclaRotacion;
  const dif = Date.UTC(anio, mes - 1, dia) - Date.UTC(a.anio, a.mes - 1, a.dia);
  const semanas = Math.round(dif / (7 * 86400000));
  const n = config.ciclo.length;
  return config.ciclo[((semanas % n) + n) % n];
}

/** Letra del equipo del domingo (E/N) para la semana de ese lunes. */
function equipoDomingo(anio, mes, dia, config) {
  const a = config.anclaDomingo;
  const dif = Date.UTC(anio, mes - 1, dia) - Date.UTC(a.anio, a.mes - 1, a.dia);
  const semanas = Math.round(dif / (7 * 86400000));
  const n = config.cicloDomingo.length;
  return config.cicloDomingo[((semanas % n) + n) % n];
}

/** Nombres (en minúscula) de quienes trabajan el domingo de esa semana. */
function genteDomingo(equipo, config) {
  return (config.equiposDomingo[equipo] || []).map(normalizar);
}

/** Cuenta los días trabajados de una fila y cuántos son AM (empiezan antes del corte). */
function conteoAM(fila, config) {
  const corte = aMinutos(config.corteAM);
  let am = 0, trabajados = 0;
  (fila || []).forEach(function (v) {
    const t = parseTurno(v);
    if (!t) return;
    trabajados++;
    if (t.ini < corte) am++;
  });
  return { am: am, trabajados: trabajados };
}

/** Una semana "fue AM" para alguien si más de la mitad de sus días fueron AM. */
function fueSemanaAM(fila, config) {
  const c = conteoAM(fila, config);
  return c.trabajados > 0 && c.am * 2 > c.trabajados;
}

/**
 * Regla principal: va AM el full time que estuvo PM en las 2 semanas anteriores.
 * semanasPrevias = [semana -1, semana -2], cada una { nombreEnMinuscula: [7 textos] } o null.
 * Devuelve el nombre, o null si falta historial o el resultado no es claro.
 */
function quienVaAM(semanasPrevias, config) {
  if (!semanasPrevias || semanasPrevias.length < 2 || !semanasPrevias[0] || !semanasPrevias[1]) return null;
  const candidatos = config.personas.filter(function (p) {
    if (p.tipo !== 'full') return false;
    return semanasPrevias.slice(0, 2).every(function (sem) {
      const fila = sem[normalizar(p.nombre)];
      return fila && !fueSemanaAM(fila, config);
    });
  });
  return candidatos.length === 1 ? candidatos[0].nombre : null;
}

/** Decide quién va AM: por historial si se puede, si no por el calendario. */
function decidirAM(lunes, config, semanasPrevias) {
  const porHistorial = quienVaAM(semanasPrevias, config);
  if (porHistorial) return { nombre: porHistorial, fuente: 'historial' };
  const tipo = tipoSemana(lunes.anio, lunes.mes, lunes.dia, config);
  return { nombre: config.amPorTipo[tipo], fuente: 'calendario' };
}

/** Letra de plantilla (A/B/C) de la persona que va AM. */
function letraDeAM(nombre, config) {
  const k = Object.keys(config.amPorTipo).filter(function (t) {
    return normalizar(config.amPorTipo[t]) === normalizar(nombre);
  });
  if (!k.length) throw new Error(nombre + ' no está en amPorTipo (Config.js)');
  return k[0];
}

/** "10:00-01:00=1; 17:00-19:00=2" -> arreglo de mínimos por bloque de 15 min. */
function parseDemanda(texto) {
  const minimo = new Array(FIN_GRILLA / PASO).fill(0);
  String(texto || '').split(';').forEach(function (parte) {
    const p = parte.trim();
    if (!p) return;
    const m = p.match(/^(.+?)\s*=\s*(\d+)$/);
    if (!m) throw new Error('Demanda mal escrita: "' + p + '" (usa 10:00-17:00=2)');
    const t = parseTurno(m[1]);
    if (!t) throw new Error('Rango mal escrito en demanda: "' + m[1] + '"');
    for (let x = t.ini; x < t.fin && x < FIN_GRILLA; x += PASO) {
      const i = x / PASO;
      minimo[i] = Math.max(minimo[i], Number(m[2]));
    }
  });
  return minimo;
}

/** Cuántas personas hay en cada bloque de 15 min para una lista de turnos. */
function cobertura(turnos) {
  const c = new Array(FIN_GRILLA / PASO).fill(0);
  turnos.forEach(function (t) {
    for (let x = t.ini; x < t.fin && x < FIN_GRILLA; x += PASO) c[x / PASO]++;
  });
  return c;
}

/** Junta bloques seguidos que cumplen una condición en rangos "hh:mm-hh:mm". */
function rangos(arr, cumple, desde, hasta) {
  const out = [];
  let ini = null;
  for (let x = desde; x <= hasta; x += PASO) {
    const ok = x < hasta && cumple(arr[x / PASO], x);
    if (ok && ini === null) ini = x;
    if (!ok && ini !== null) { out.push(aTexto(ini) + '-' + aTexto(x)); ini = null; }
  }
  return out;
}

/** Lee la hoja Demanda (filas ya leídas) a un objeto por día. */
function leerDemanda(filas) {
  const porDia = {};
  filas.forEach(function (f) {
    const d = DIAS.indexOf(normalizar(f[0]));
    if (d < 0) return;
    const ini = aMinutos(f[1]);
    let fin = aMinutos(f[2]);
    if (ini === null || fin === null) throw new Error('Hora de apertura/cierre mal escrita en Demanda (' + f[0] + ')');
    if (fin <= ini) fin += 1440;
    porDia[d] = { ini: ini, fin: fin, minimo: parseDemanda(f[3]) };
  });
  return porDia;
}

/** Hoja Plantillas -> { A: { nicolas: [7 textos] }, B: ... } */
function leerPlantillas(filas) {
  const out = {};
  filas.forEach(function (f) {
    const tipo = String(f[0] || '').trim().toUpperCase();
    const nombre = normalizar(f[1]);
    if (!tipo || !nombre) return;
    out[tipo] = out[tipo] || {};
    out[tipo][nombre] = f.slice(2, 9).map(function (v) { return String(v == null ? '' : v).trim(); });
  });
  return out;
}

/** Hoja Part-time -> { maria: {dias, cantidad, obligatorios, opciones} } */
function leerPartTime(filas) {
  const out = {};
  const letras = function (txt) {
    return String(txt || '').split(',').map(function (s) { return s.trim().toUpperCase(); })
      .filter(Boolean).map(function (s) {
        if (!(s in LETRAS_DIA)) throw new Error('Día "' + s + '" no válido en Part-time (usa L,M,X,J,V,S,D)');
        return LETRAS_DIA[s];
      });
  };
  filas.forEach(function (f) {
    const nombre = normalizar(f[0]);
    if (!nombre) return;
    const opciones = String(f[4] || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    opciones.forEach(function (o) {
      if (!parseTurno(o)) throw new Error('Turno "' + o + '" mal escrito en Part-time (' + f[0] + ')');
    });
    out[nombre] = {
      dias: letras(f[1]),
      cantidad: Number(f[2]) || 0,
      obligatorios: letras(f[3]),
      opciones: opciones,
    };
  });
  return out;
}

/** Todas las combinaciones de k elementos de una lista. */
function combinaciones(lista, k) {
  if (k === 0) return [[]];
  if (lista.length < k) return [];
  const [primero, ...resto] = lista;
  return combinaciones(resto, k - 1).map(function (c) { return [primero].concat(c); })
    .concat(combinaciones(resto, k));
}

/** Posibles semanas de UN part-time: lista de { turnos: {dia: texto}, horas }. */
function opcionesPartTime(persona, reglas) {
  const libres = reglas.dias.filter(function (d) { return reglas.obligatorios.indexOf(d) < 0; });
  const faltan = reglas.cantidad - reglas.obligatorios.length;
  const out = [];
  combinaciones(libres, Math.max(0, faltan)).forEach(function (extra) {
    const dias = reglas.obligatorios.concat(extra).sort();
    const recorrer = function (i, actual, horas, orden) {
      if (i === dias.length) {
        if (horas <= persona.maxPlanilla + 1e-9) out.push({ turnos: Object.assign({}, actual), horas: horas, orden: orden });
        return;
      }
      reglas.opciones.forEach(function (op, idx) {
        actual[dias[i]] = op;
        recorrer(i + 1, actual, horas + horasPlanilla(parseTurno(op)), orden + idx);
        delete actual[dias[i]];
      });
    };
    recorrer(0, {}, 0, 0);
  });
  return out;
}

/**
 * Regla de reparto: si ya hay N full time de noche, los part-time de ese día no pueden ir todos de noche;
 * y si son dos o más, tampoco todos AM. Devuelve cuántas veces se rompe la regla ese día (0 = ok).
 */
function fallasRepartoPart(turnosFull, turnosPart, config) {
  if (!config.fullNocheParaPartAM || !turnosPart.length) return 0;
  const corte = aMinutos(config.corteAM);
  const fullNoche = turnosFull.filter(function (t) { return t.ini >= corte; }).length;
  if (fullNoche < config.fullNocheParaPartAM) return 0;
  const maxAM = aMinutos(config.inicioMaxPartAM || config.corteAM);
  const partAM = turnosPart.filter(function (t) { return t.ini <= maxAM; }).length;
  let fallas = 0;
  if (partAM === 0) fallas++;
  if (turnosPart.length >= 2 && partAM === turnosPart.length) fallas++;
  return fallas;
}

/** Cuánta gente falta (en bloques de 15 min) en un día. */
function deficitDia(turnos, dem) {
  if (!dem) return { falta: 0, sobra: 0, vacio: 0 };
  const c = cobertura(turnos);
  let falta = 0, sobra = 0, vacio = 0;
  for (let x = dem.ini; x < dem.fin; x += PASO) {
    const i = x / PASO;
    if (c[i] === 0) vacio++;
    if (c[i] < dem.minimo[i]) falta += dem.minimo[i] - c[i];
    else sobra += c[i] - dem.minimo[i];
  }
  return { falta: falta, sobra: sobra, vacio: vacio };
}

/**
 * Arma la semana: full time desde la plantilla (quién va AM + equipo del domingo),
 * part-time eligiendo la combinación que deja menos huecos según la Demanda.
 * Devuelve { tipo, grilla: [[7 textos] por persona en orden de config.personas] }.
 */
function generarSemana(lunes, config, plantillas, partTime, demanda, semanasPrevias) {
  const am = decidirAM(lunes, config, semanasPrevias);
  const tipo = letraDeAM(am.nombre, config);
  const equipo = equipoDomingo(lunes.anio, lunes.mes, lunes.dia, config);
  const clave = tipo + '-' + equipo; // ej. "B-N"
  const plantilla = plantillas[clave];
  if (!plantilla) {
    throw new Error('No hay plantilla "' + clave + '" en la hoja Plantillas. Si tu hoja todavía usa A/B/C, ' +
      'renómbrala (ej. Plantillas viejas) y usa Horarios → Crear hojas de configuración.');
  }
  const domingo = genteDomingo(equipo, config);

  const grilla = config.personas.map(function (p) {
    if (p.tipo === 'full') {
      const fila = plantilla[normalizar(p.nombre)];
      if (!fila) throw new Error('Falta ' + p.nombre + ' en la plantilla ' + clave);
      return fila.slice();
    }
    return new Array(7).fill('no');
  });

  // Turnos fijos de cada día (los full time).
  const base = DIAS.map(function (_, d) {
    return grilla.map(function (fila) { return parseTurno(fila[d]); }).filter(Boolean);
  });

  const parts = [];
  config.personas.forEach(function (p, i) {
    if (p.tipo !== 'part') return;
    const original = partTime[normalizar(p.nombre)];
    if (!original) return; // sin reglas: queda "no" toda la semana
    // El domingo lo manda el equipo: si le toca, es obligatorio; si no, no puede.
    const reglas = Object.assign({}, original, {
      dias: original.dias.filter(function (d) { return d !== 6; }),
      obligatorios: original.obligatorios.filter(function (d) { return d !== 6; }),
    });
    if (domingo.indexOf(normalizar(p.nombre)) >= 0) {
      reglas.dias = reglas.dias.concat([6]);
      reglas.obligatorios = reglas.obligatorios.concat([6]);
    }
    parts.push({ fila: i, opciones: opcionesPartTime(p, reglas) });
  });

  // Búsqueda completa: pocas combinaciones (miles), Apps Script lo hace en segundos.
  let mejor = null;
  const extra = DIAS.map(function () { return []; });
  const buscar = function (k, ordenTotal, elegidas) {
    if (k === parts.length) {
      let falta = 0, sobra = 0, reparto = 0, vacio = 0;
      for (let d = 0; d < 7; d++) {
        const r = deficitDia(base[d].concat(extra[d]), demanda[d]);
        falta += r.falta; sobra += r.sobra; vacio += r.vacio;
        reparto += fallasRepartoPart(base[d], extra[d], config);
      }
      // Prioridad: 1) barra nunca vacía, 2) reparto de part-time, 3) Demanda.
      const puntaje = vacio * 1e9 + reparto * 1e7 + falta * 1000 + sobra + ordenTotal * 0.01;
      if (!mejor || puntaje < mejor.puntaje) mejor = { puntaje: puntaje, elegidas: elegidas.slice(), falta: falta };
      return;
    }
    parts[k].opciones.forEach(function (op) {
      const agregados = [];
      Object.keys(op.turnos).forEach(function (d) {
        extra[d].push(parseTurno(op.turnos[d]));
        agregados.push(d);
      });
      elegidas.push(op);
      buscar(k + 1, ordenTotal + op.orden, elegidas);
      elegidas.pop();
      agregados.forEach(function (d) { extra[d].pop(); });
    });
  };
  buscar(0, 0, []);

  if (mejor) {
    mejor.elegidas.forEach(function (op, k) {
      Object.keys(op.turnos).forEach(function (d) { grilla[parts[k].fila][d] = op.turnos[d]; });
    });
  }
  return { tipo: tipo, equipo: equipo, clave: clave, am: am, grilla: grilla };
}

/**
 * Revisa una semana. Devuelve [{nivel: 'error'|'aviso', dia, fila, msg}].
 * dia/fila pueden ser null si el problema es de la semana completa.
 * lunesSiguiente: { nombreNormalizado: texto } para la regla de medianoche del domingo.
 * equipo: letra del equipo del domingo (E/N); si es null no se revisa el domingo.
 * amEsperado: nombre de quien debe ir AM; si es null no se revisa.
 */
function revisarSemana(grilla, config, demanda, lunesSiguiente, equipo, amEsperado) {
  const out = [];
  const add = function (nivel, dia, fila, msg) { out.push({ nivel: nivel, dia: dia, fila: fila, msg: msg }); };
  const corteAM = aMinutos(config.corteAM);

  // Formato y topes por persona.
  config.personas.forEach(function (p, f) {
    let planilla = 0, trabajadas = 0, diasTrab = 0, tieneLibre = false;
    for (let d = 0; d < 7; d++) {
      const v = grilla[f][d];
      const t = parseTurno(v);
      if (!t) {
        const e = normalizar(v);
        if (e === 'libre') tieneLibre = true;
        if (e && config.estados.indexOf(e) < 0) add('error', d, f, p.nombre + ': "' + v + '" no es un turno válido (usa 10:00-18:00)');
        continue;
      }
      diasTrab++;
      planilla += horasPlanilla(t);
      trabajadas += horasTrabajadas(t, config);
      if (horasTrabajadas(t, config) > config.maxTrabajadasDia + 1e-9) {
        add('error', d, f, p.nombre + ' ' + DIAS[d] + ': ' + horasTrabajadas(t, config) + ' h trabajadas (máx ' + config.maxTrabajadasDia + ')');
      }
      // Regla de medianoche: de jueves a domingo, si mañana tiene libre, sale a las 00:00 como máximo.
      if (config.diasReglaMedianoche.indexOf(d) >= 0 && t.fin > 1440) {
        const manana = d < 6 ? grilla[f][d + 1] : (lunesSiguiente || {})[normalizar(p.nombre)];
        if (normalizar(manana) === 'libre') {
          add('error', d, f, p.nombre + ' ' + DIAS[d] + ': sale a las ' + aTexto(t.fin) + ' y al día siguiente tiene libre (debe salir 00:00 máx)');
        }
      }
    }
    if (p.maxPlanilla != null && planilla > p.maxPlanilla + 1e-9) {
      add('aviso', null, f, p.nombre + ': ' + planilla + ' h en la semana, ' + (planilla - p.maxPlanilla) + ' h extra sobre su contrato de ' + p.maxPlanilla + ' h');
    }
    if (p.maxTrabajadas != null) {
      if (trabajadas > p.maxTrabajadas + 1e-9) add('error', null, f, p.nombre + ': ' + trabajadas + ' h trabajadas (máx ' + p.maxTrabajadas + ')');
      else if (trabajadas < p.maxTrabajadas - 1e-9) add('aviso', null, f, p.nombre + ': ' + trabajadas + ' h trabajadas (le faltan ' + (p.maxTrabajadas - trabajadas) + ')');
    }
    if (p.tipo === 'full') {
      if (diasTrab > config.maxDiasFull) add('error', null, f, p.nombre + ': ' + diasTrab + ' días trabajados (máx ' + config.maxDiasFull + ')');
      if (!tieneLibre && diasTrab >= 6) add('aviso', null, f, p.nombre + ': no tiene ningún día marcado "libre"');
    }
  });

  // Quien va AM debe tener la mayoría de sus días en AM.
  if (amEsperado) {
    const f = config.personas.findIndex(function (p) { return normalizar(p.nombre) === normalizar(amEsperado); });
    if (f >= 0) {
      const c = conteoAM(grilla[f], config);
      if (c.trabajados > 0 && c.am * 2 <= c.trabajados) {
        add('error', null, f, amEsperado + ' va AM esta semana, pero solo tiene ' + c.am + ' de ' + c.trabajados + ' días AM');
      } else {
        // Tiene mayoría AM, pero algún día suelto en PM: aviso (puede ser una excepción acordada).
        const corte = aMinutos(config.corteAM);
        grilla[f].forEach(function (v, d) {
          const t = parseTurno(v);
          if (t && t.ini >= corte) add('aviso', d, f, amEsperado + ' va AM, pero el ' + DIAS[d] + ' entra PM (' + v + ')');
        });
      }
    }
  }

  // Equipo del domingo: a quien le toca debe estar; si trabaja otro, es un extra.
  if (equipo) {
    const toca = genteDomingo(equipo, config);
    config.personas.forEach(function (p, f) {
      const trabaja = !!parseTurno(grilla[f][6]);
      const leToca = toca.indexOf(normalizar(p.nombre)) >= 0;
      if (leToca && !trabaja) add('error', 6, f, 'domingo: le toca a ' + p.nombre + ' (equipo ' + equipo + ')');
      if (!leToca && trabaja) add('aviso', 6, f, 'domingo: ' + p.nombre + ' trabaja, pero no es su domingo (extra)');
    });
  }

  // Reglas por día.
  for (let d = 0; d < 7; d++) {
    const turnos = [];
    grilla.forEach(function (fila, f) { const t = parseTurno(fila[d]); if (t) turnos.push({ t: t, f: f }); });
    const dem = demanda[d];

    if (dem) {
      turnos.forEach(function (x) {
        if (x.t.ini < dem.ini) {
          add('error', d, x.f, config.personas[x.f].nombre + ' ' + DIAS[d] + ': entra a las ' + aTexto(x.t.ini) +
            ', antes del inicio (' + aTexto(dem.ini) + ')');
        }
      });
      const c = cobertura(turnos.map(function (x) { return x.t; }));
      rangos(c, function (n) { return n === 0; }, dem.ini, dem.fin).forEach(function (r) {
        add('error', d, null, DIAS[d] + ': barra vacía ' + r);
      });
      rangos(c, function (n, x) { return n > 0 && n < dem.minimo[x / PASO]; }, dem.ini, dem.fin).forEach(function (r) {
        add('aviso', d, null, DIAS[d] + ': menos gente que la demanda ' + r);
      });
    }

    const full = turnos.filter(function (x) { return config.personas[x.f].tipo === 'full'; }).map(function (x) { return x.t; });
    const part = turnos.filter(function (x) { return config.personas[x.f].tipo === 'part'; }).map(function (x) { return x.t; });
    if (fallasRepartoPart(full, part, config) > 0) {
      add('aviso', d, null, DIAS[d] + ': ya hay ' + config.fullNocheParaPartAM +
        ' full time de noche; un part-time debería ir AM (y si son dos, uno AM y otro de noche)');
    }

    if (config.diasSinReglaTraslape.indexOf(d) < 0) {
      const am = turnos.filter(function (x) { return x.t.ini < corteAM; });
      const pm = turnos.filter(function (x) { return x.t.ini >= corteAM; });
      if (am.length === 1 && pm.length === 1) {
        const tras = Math.min(am[0].t.fin, pm[0].t.fin) - Math.max(am[0].t.ini, pm[0].t.ini);
        if (tras < config.traslapeMin) {
          add('error', d, pm[0].f, DIAS[d] + ': 1 AM y 1 PM con ' + Math.max(0, tras) + ' min de traslape (mín ' + config.traslapeMin + ')');
        }
      }
    }
  }
  return out;
}

if (typeof module !== 'undefined') {
  module.exports = {
    DIAS, parseTurno, textoTurno, aTexto, aMinutos, horasPlanilla, horasTrabajadas,
    tipoSemana, equipoDomingo, genteDomingo, conteoAM, fueSemanaAM, quienVaAM, decidirAM, letraDeAM, parseDemanda, cobertura, leerDemanda, leerPlantillas, leerPartTime,
    opcionesPartTime, fallasRepartoPart, generarSemana, revisarSemana,
  };
}
