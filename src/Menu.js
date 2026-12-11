/**
 * Menu.js — agrega el menú "Horarios" cada vez que se abre la planilla.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Horarios')
    .addItem('1. Generar borrador de semana', 'generarBorrador')
    .addItem('2. Revisar borrador', 'revisarBorrador')
    .addItem('3. Publicar borrador en el mes', 'publicarBorrador')
    .addSeparator()
    .addItem('Crear hojas de configuración', 'crearHojasConfig')
    .addToUi();
}