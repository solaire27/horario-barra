/**
 * Hojas.js — todo lo que lee o escribe en la planilla (SpreadsheetApp).
 * La lógica de verdad está en Logica.js; aquí solo se mueve información.
 */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const COLOR_ERROR = '#f4cccc';
const COLOR_AVISO = '#fff2cc';
// Solo se usan si la pestaña del mes no tiene ninguna semana para copiarle el formato.
const COLOR_ENCABEZADO = '#d9d9d9';
const COLOR_NOMBRES = '#cccccc';
const COLOR_HORAS = '#bf9000';
const FILA_DIAS_BORRADOR = 3; // fila con "lunes 14", "martes 15"...

function libro_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function sumarDias_(f, n) {
  const d = new Date(Date.UTC(f.anio, f.mes - 1, f.dia + n));
  return { anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() };
}

function textoFecha_(f) { return pad2(f.dia) + '-' + pad2(f.mes) + '-' + f.anio; }

function parseFecha_(texto) {
  const m = String(texto || '').trim().match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
  if (!m) return null;
  const f = { anio: Number(m[3]), mes: Number(m[2]), dia: Number(m[1]) };
  const d = new Date(Date.UTC(f.anio, f.mes - 1, f.dia));
  if (d.getUTCDate() !== f.dia) return null; // ej. 31-02
  return f;
}

function esLunes_(f) { return new Date(Date.UTC(f.anio, f.mes - 1, f.dia)).getUTCDay() === 1; }

function proximoLunes_() {
  const hoy = Utilities.formatDate(new Date(), libro_().getSpreadsheetTimeZone(), 'yyyy-MM-dd').split('-');
  const f = { anio: Number(hoy[0]), mes: Number(hoy[1]), dia: Number(hoy[2]) };
  const dow = new Date(Date.UTC(f.anio, f.mes - 1, f.dia)).getUTCDay(); // 0 = domingo
  return sumarDias_(f, ((8 - dow) % 7) || 7);
}

/** Crea Plantillas, Part-time y Demanda si no existen. No pisa las que ya existen. */
function crearHojasConfig() {
  const ss = libro_();
  const s = CONFIG.semillas;
  const h = CONFIG.hojas;
  const creadas = [];
  const crear = function (nombre, encabezado, filas, nota) {
    if (ss.getSheetByName(nombre)) return;
    const hoja = ss.insertSheet(nombre);
    hoja.getRange(1, 1, 1, encabezado.length).setValues([encabezado]).setFontWeight('bold');
    const r = hoja.getRange(2, 1, filas.length, encabezado.length);
    r.setNumberFormat('@'); // texto plano: que Sheets no convierta "10:00" en hora
    r.setValues(filas.map(function (f) { return f.map(String); }));
    hoja.getRange(1, 1).setNote(nota);
    hoja.setFrozenRows(1);
    hoja.autoResizeColumns(1, encabezado.length);
    creadas.push(nombre);
  };
  crear(h.plantillas, ['Semana', 'Persona'].concat(DIAS), s.plantillas,
    'Semana = tipo AM + equipo del domingo. A = Evandro AM, B = Javi AM, C = Nicolas AM (16-11-2026 fue A). ' +
    'E = domingo Evandro + Matias + Maria, N = domingo Maria + Nicolas + Javi (23-11-2026 fue E).');
  crear(h.partTime, ['Persona', 'Días posibles', 'Días por semana', 'Días obligatorios', 'Opciones de turno'], s.partTime,
    'Días con letras L,M,X,J,V,S,D. Opciones separadas por coma, la primera es la preferida.');
  crear(h.demanda, ['Día', 'Inicio cobertura', 'Cierre', 'Mínimo de personas'], s.demanda,
    'Formato: 10:00-17:00=2; 19:00-02:30=3. Si dos rangos se pisan, vale el número más alto.');
  SpreadsheetApp.getUi().alert(creadas.length
    ? 'Hojas creadas: ' + creadas.join(', ') + '. Revisa que las plantillas estén bien antes de generar.'
    : 'Las hojas de configuración ya existían, no se tocó nada.');
}

function filasHoja_(nombre) {
  const hoja = libro_().getSheetByName(nombre);
  if (!hoja) throw new Error('Falta la hoja "' + nombre + '". Usa Horarios → Crear hojas de configuración.');
  return hoja.getDataRange().getDisplayValues().slice(1); // sin encabezado
}

function leerConfigHojas_() {
  return {
    plantillas: leerPlantillas(filasHoja_(CONFIG.hojas.plantillas)),
    partTime: leerPartTime(filasHoja_(CONFIG.hojas.partTime)),
    demanda: leerDemanda(filasHoja_(CONFIG.hojas.demanda)),
  };
}

/** Etiquetas "lunes 30", "martes 1(diciembre)" vistas desde la pestaña de un mes. */
function etiquetasDias_(lunes, mesHoja) {
  return DIAS.map(function (nombre, i) {
    const f = sumarDias_(lunes, i);
    return nombre + ' ' + f.dia + (f.mes !== mesHoja ? '(' + MESES[f.mes - 1] + ')' : '');
  });
}

/** La misma fórmula de suma de horas que usas en la columna I. */
function formulaHoras_(fila) {
  return '=ARRAYFORMULA(SUM(IFERROR(LET(h, B' + fila + ':H' + fila +
    ', s, TIMEVALUE(LEFT(h, FIND("-", h)-1)), e, TIMEVALUE(MID(h, FIND("-", h)+1, 5)), (e-s+(e<s))*24), 0)))';
}

/** Escribe un bloque semanal (encabezado + personas + fórmula) desde la fila indicada. */
function escribirBloque_(hoja, filaEncabezado, etiquetas, grilla) {
  const n = CONFIG.personas.length;
  hoja.getRange(filaEncabezado, 2, 1, 7).setValues([etiquetas]);
  const cuerpo = hoja.getRange(filaEncabezado + 1, 1, n, 8);
  cuerpo.setNumberFormat('@');
  cuerpo.setValues(CONFIG.personas.map(function (p, i) { return [p.nombre].concat(grilla[i]); }));
  hoja.getRange(filaEncabezado + 1, 9, n, 1).setNumberFormat('0.0')
    .setFormulas(CONFIG.personas.map(function (_, i) { return [formulaHoras_(filaEncabezado + 1 + i)]; }));
}

/**
 * Busca una semana ya publicada en las pestañas de mes (por su "lunes N").
 * Devuelve { nombreEnMinuscula: [7 textos] } o null si no la encuentra.
 */
function leerSemanaPublicada_(lunes) {
  const domingo = sumarDias_(lunes, 6);
  const meses = [lunes.mes, domingo.mes];
  const patron = new RegExp('^lunes\\s*' + lunes.dia + '(\\D|$)');
  for (const mes of meses) {
    const hoja = libro_().getSheetByName(MESES[mes - 1]);
    if (!hoja || hoja.getLastRow() === 0) continue;
    const datos = hoja.getRange(1, 1, hoja.getLastRow(), 8).getDisplayValues();
    let fila = -1;
    datos.forEach(function (r, i) { if (patron.test(normalizar(r[1]))) fila = i; }); // la última que calce
    if (fila < 0) continue;
    const semana = {};
    for (let i = fila + 1; i < datos.length && normalizar(datos[i][0]); i++) {
      semana[normalizar(datos[i][0])] = datos[i].slice(1, 8);
    }
    return semana;
  }
  return null;
}

/** Las 2 semanas anteriores publicadas: [semana -1, semana -2]. */
function semanasPrevias_(lunes) {
  return [leerSemanaPublicada_(sumarDias_(lunes, -7)), leerSemanaPublicada_(sumarDias_(lunes, -14))];
}

/**
 * Deja un bloque con el mismo formato que una semana modelo (colores, bordes, letra).
 * hojaModelo/filaModelo: dónde está el encabezado de la semana modelo (null/-1 si no hay).
 * Las celdas de turnos quedan sin color, para no copiar los rojos/amarillos de excepciones.
 */
function aplicarFormato_(hoja, fila, hojaModelo, filaModelo) {
  const n = CONFIG.personas.length;
  const esElMismo = hojaModelo && hojaModelo.getName() === hoja.getName() && filaModelo === fila;
  if (hojaModelo && filaModelo > 0 && !esElMismo) {
    hojaModelo.getRange(filaModelo, 1, n + 1, 9)
      .copyTo(hoja.getRange(fila, 1, n + 1, 9), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  } else if (!hojaModelo) {
    hoja.getRange(fila, 2, 1, 7).setBackground(COLOR_ENCABEZADO);
    hoja.getRange(fila + 1, 1, n, 1).setBackground(COLOR_NOMBRES);
    hoja.getRange(fila + 1, 9, n, 1).setBackground(COLOR_HORAS);
  }
  hoja.getRange(fila + 1, 2, n, 7).setBackground(null);
}

function hoy_() {
  const p = Utilities.formatDate(new Date(), libro_().getSpreadsheetTimeZone(), 'yyyy-MM-dd').split('-');
  return { anio: Number(p[0]), mes: Number(p[1]), dia: Number(p[2]) };
}

function aDias_(f) { return Date.UTC(f.anio, f.mes - 1, f.dia) / 86400000; }

/**
 * "lunes 30" escrito en la pestaña de un mes puede ser de ese mes o del anterior
 * (ej. "lunes 30" en diciembre = 30 de noviembre). Se elige la fecha que de verdad
 * cae lunes y que está más cerca de hoy.
 */
function fechaDeLunes_(dia, mesHoja, hoy) {
  let mejor = null;
  [hoy.anio - 1, hoy.anio, hoy.anio + 1].forEach(function (anio) {
    [0, -1].forEach(function (corrimiento) {
      let mes = mesHoja + corrimiento;
      let a = anio;
      if (mes < 1) { mes = 12; a--; }
      const f = { anio: a, mes: mes, dia: dia };
      const d = new Date(Date.UTC(a, mes - 1, dia));
      if (d.getUTCDate() !== dia || d.getUTCDay() !== 1) return;
      if (!mejor || Math.abs(aDias_(f) - aDias_(hoy)) < Math.abs(aDias_(mejor) - aDias_(hoy))) mejor = f;
    });
  });
  return mejor;
}

/** La semana publicada más reciente de todas las pestañas de mes: { fecha, hoja, fila } o null. */
function ultimaSemanaPublicada_() {
  const hoy = hoy_();
  let ultima = null;
  MESES.forEach(function (nombre, i) {
    const hoja = libro_().getSheetByName(nombre);
    if (!hoja || hoja.getLastRow() === 0) return;
    hoja.getRange(1, 2, hoja.getLastRow(), 1).getDisplayValues().forEach(function (v, fila) {
      const m = normalizar(v[0]).match(/^lunes\s*(\d{1,2})/);
      if (!m) return;
      const f = fechaDeLunes_(Number(m[1]), i + 1, hoy);
      if (f && (!ultima || aDias_(f) > aDias_(ultima.fecha))) ultima = { fecha: f, hoja: hoja, fila: fila + 1 };
    });
  });
  return ultima;
}

function hojaBorrador_() {
  const ss = libro_();
  return ss.getSheetByName(CONFIG.hojas.borrador) || ss.insertSheet(CONFIG.hojas.borrador);
}

function generarBorrador() {
  const ui = SpreadsheetApp.getUi();
  const ultima = ultimaSemanaPublicada_();
  const sugerido = ultima ? sumarDias_(ultima.fecha, 7) : proximoLunes_();
  const resp = ui.prompt('Generar semana',
    'Fecha del lunes (dd-mm-aaaa). Déjalo vacío para el ' + textoFecha_(sugerido) +
    (ultima ? ' (la semana siguiente a la última publicada).' : '.'),
    ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  const texto = resp.getResponseText().trim();
  const lunes = texto ? parseFecha_(texto) : sugerido;
  if (!lunes || !esLunes_(lunes)) { ui.alert('Esa fecha no es un lunes válido (formato dd-mm-aaaa).'); return; }

  const cfg = leerConfigHojas_();
  const res = generarSemana(lunes, CONFIG, cfg.plantillas, cfg.partTime, cfg.demanda, semanasPrevias_(lunes));

  const hoja = hojaBorrador_();
  hoja.clear();
  hoja.getRange(1, 1, 1, 8).setValues([['Semana del lunes', '', 'Plantilla', res.clave, 'Domingo',
    CONFIG.equiposDomingo[res.equipo].join(', '), 'AM', res.am.nombre + ' (según ' + res.am.fuente + ')']]);
  hoja.getRange(1, 2).setNumberFormat('@').setValue(textoFecha_(lunes));
  hoja.getRange(1, 1).setFontWeight('bold');
  escribirBloque_(hoja, FILA_DIAS_BORRADOR, etiquetasDias_(lunes, lunes.mes), res.grilla);
  hoja.activate();
  revisarBorrador();
}

/** Revisa el Borrador, pinta las celdas con problemas y escribe la lista abajo. Devuelve los problemas. */
function revisarBorrador() {
  const hoja = libro_().getSheetByName(CONFIG.hojas.borrador);
  if (!hoja) throw new Error('No hay Borrador. Usa primero Horarios → Generar borrador.');
  const n = CONFIG.personas.length;
  const lunes = parseFecha_(hoja.getRange(1, 2).getDisplayValue());
  if (!lunes) throw new Error('La celda B1 del Borrador debe tener la fecha del lunes (dd-mm-aaaa).');
  const grilla = hoja.getRange(FILA_DIAS_BORRADOR + 1, 2, n, 7).getDisplayValues();

  const cfg = leerConfigHojas_();
  const equipo = equipoDomingo(lunes.anio, lunes.mes, lunes.dia, CONFIG);
  const previas = semanasPrevias_(lunes);
  const am = decidirAM(lunes, CONFIG, previas);

  // Para la regla del domingo: qué tiene cada full time el lunes siguiente.
  // La semana siguiente va AM quien estuvo PM en esta y en la anterior.
  const estaSemana = {};
  CONFIG.personas.forEach(function (p, i) { estaSemana[normalizar(p.nombre)] = grilla[i]; });
  const sig = sumarDias_(lunes, 7);
  const amSig = decidirAM(sig, CONFIG, [estaSemana, previas[0]]);
  const claveSig = letraDeAM(amSig.nombre, CONFIG) + '-' + equipoDomingo(sig.anio, sig.mes, sig.dia, CONFIG);
  const plantillaSig = cfg.plantillas[claveSig] || {};
  const lunesSiguiente = {};
  Object.keys(plantillaSig).forEach(function (k) { lunesSiguiente[k] = plantillaSig[k][0]; });

  const problemas = revisarSemana(grilla, CONFIG, cfg.demanda, lunesSiguiente, equipo, am.nombre);

  // Mismo formato que la última semana publicada; después se pintan los problemas encima.
  const modelo = ultimaSemanaPublicada_();
  aplicarFormato_(hoja, FILA_DIAS_BORRADOR, modelo ? modelo.hoja : null, modelo ? modelo.fila : -1);

  // Colores: rojo = error, amarillo = aviso. El rojo gana.
  const fondos = grilla.map(function (fila) { return fila.map(function () { return null; }); });
  const nombres = hoja.getRange(FILA_DIAS_BORRADOR + 1, 1, n, 1).getBackgrounds(); // gris del modelo
  const marcados = {}; // celdas de nombre ya pintadas por un problema
  const pintar = function (actual, color) { return actual === COLOR_ERROR ? actual : color; };
  problemas.forEach(function (p) {
    const color = p.nivel === 'error' ? COLOR_ERROR : COLOR_AVISO;
    if (p.fila != null && p.dia != null) fondos[p.fila][p.dia] = pintar(fondos[p.fila][p.dia], color);
    else if (p.dia != null) for (let f = 0; f < n; f++) fondos[f][p.dia] = pintar(fondos[f][p.dia], color);
    else if (p.fila != null) {
      nombres[p.fila][0] = marcados[p.fila] ? pintar(nombres[p.fila][0], color) : color;
      marcados[p.fila] = true;
    }
  });
  hoja.getRange(FILA_DIAS_BORRADOR + 1, 2, n, 7).setBackgrounds(fondos);
  hoja.getRange(FILA_DIAS_BORRADOR + 1, 1, n, 1).setBackgrounds(nombres);

  const filaLista = FILA_DIAS_BORRADOR + n + 2;
  hoja.getRange(filaLista, 1, Math.max(hoja.getMaxRows() - filaLista + 1, 1), 8).clearContent();
  const lineas = problemas.length
    ? problemas.map(function (p) { return [(p.nivel === 'error' ? 'ERROR: ' : 'Aviso: ') + p.msg]; })
    : [['Sin problemas.']];
  hoja.getRange(filaLista, 1).setValue('Revisión').setFontWeight('bold');
  hoja.getRange(filaLista + 1, 1, lineas.length, 1).setValues(lineas);
  return problemas;
}

/** Copia el Borrador a la pestaña del mes (y a la del mes siguiente si la semana cruza de mes). */
function publicarBorrador() {
  const ui = SpreadsheetApp.getUi();
  const problemas = revisarBorrador();
  const errores = problemas.filter(function (p) { return p.nivel === 'error'; }).length;
  if (errores > 0) {
    const r = ui.alert('Publicar', 'Hay ' + errores + ' error(es) marcados en rojo. Si son excepciones acordadas, puedes publicar igual. ¿Publicar?', ui.ButtonSet.YES_NO);
    if (r !== ui.Button.YES) return;
  }
  const hojaB = libro_().getSheetByName(CONFIG.hojas.borrador);
  const lunes = parseFecha_(hojaB.getRange(1, 2).getDisplayValue());
  const grilla = hojaB.getRange(FILA_DIAS_BORRADOR + 1, 2, CONFIG.personas.length, 7).getDisplayValues();

  const meses = [];
  for (let i = 0; i < 7; i++) {
    const m = sumarDias_(lunes, i).mes;
    if (meses.indexOf(m) < 0) meses.push(m);
  }
  const publicadas = [];
  for (const mes of meses) {
    const nombre = MESES[mes - 1];
    const hoja = libro_().getSheetByName(nombre) || libro_().insertSheet(nombre);
    const etiquetas = etiquetasDias_(lunes, mes);
    // ¿Ya existe esta semana en la pestaña? Se busca el "lunes N" en la columna B.
    const colB = hoja.getLastRow() ? hoja.getRange(1, 2, hoja.getLastRow(), 1).getDisplayValues() : [];
    let fila = -1;
    let modelo = -1; // última semana de la pestaña, para copiarle el formato
    colB.forEach(function (v, i) {
      const t = normalizar(v[0]);
      if (t === normalizar(etiquetas[0])) fila = i + 1;
      else if (t.indexOf('lunes') === 0) modelo = i + 1;
    });
    if (fila > 0) {
      const r = ui.alert('Publicar', 'La semana "' + etiquetas[0] + '" ya está en "' + nombre + '". ¿Reemplazarla?', ui.ButtonSet.YES_NO);
      if (r !== ui.Button.YES) continue;
    } else {
      fila = hoja.getLastRow() === 0 ? 2 : hoja.getLastRow() + 3; // 2 filas vacías entre semanas, como ahora
    }
    escribirBloque_(hoja, fila, etiquetas, grilla);
    aplicarFormato_(hoja, fila, modelo > 0 ? hoja : null, modelo);
    publicadas.push(nombre);
  }
  ui.alert(publicadas.length ? 'Publicado en: ' + publicadas.join(', ') : 'No se publicó nada.');
}
