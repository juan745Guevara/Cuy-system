// Pruebas de los helpers de lib/ (issue #48). Node 24 ejecuta los .ts directamente.
// La zona horaria se fija en Lima antes de crear cualquier fecha.
process.env.TZ = 'America/Lima';

import test from 'node:test';
import assert from 'node:assert/strict';
import { hoyLocal, fechaCorta } from '../src/lib/fechas.ts';
import { mensajeDeError, ErrorParaUsuario } from '../src/lib/errores.ts';

test('a las 20:00 en Lima, hoyLocal sigue en el mismo día (toISOString ya da mañana)', () => {
  const noche = new Date('2026-12-15T20:00:00-05:00');
  assert.equal(noche.toISOString().slice(0, 10), '2026-12-16');
  assert.equal(hoyLocal(noche), '2026-12-15');
  assert.equal(hoyLocal(new Date('2026-12-15T00:05:00-05:00')), '2026-12-15');
  assert.equal(hoyLocal(new Date('2026-01-01T23:59:00-05:00')), '2026-01-01');
});

test('fechaCorta da dd/mm/aaaa y nada si no hay fecha', () => {
  assert.equal(fechaCorta('2026-10-05'), '05/10/2026');
  assert.equal(fechaCorta('2026-10-05T00:00:00.000Z'), '05/10/2026');
  assert.equal(fechaCorta(null), '');
  assert.equal(fechaCorta('05/10/2026'), '');
});

test('mensajeDeError usa el mensaje del backend, o el respaldo', () => {
  assert.equal(mensajeDeError({ response: { status: 400, data: { error: 'Fecha inválida' } } }, 'x'), 'Fecha inválida');
  assert.equal(mensajeDeError({ response: { status: 400, data: { message: ['a', 'b'] } } }, 'x'), 'a. b');
  assert.equal(mensajeDeError({ response: { status: 500, data: {} } }, 'No se pudo guardar'), 'No se pudo guardar');
  assert.equal(mensajeDeError({ request: {} }, 'x'), 'No hay conexión con el servidor. Revise su red e intente de nuevo.');
  assert.equal(mensajeDeError(new ErrorParaUsuario('No hay datos para exportar'), 'x'), 'No hay datos para exportar');
  // Un error cualquiera de JavaScript no se muestra en crudo (suele estar en inglés).
  assert.equal(mensajeDeError(new Error('Request failed with status code 500'), 'No se pudo exportar'), 'No se pudo exportar');
});

test('el área muestra su propósito solo si no repite el nombre', async () => {
  const { nombreConProposito } = await import('../src/lib/areas.ts');
  assert.equal(nombreConProposito('Engorde', 'engorde_descarte'), 'Engorde (Engorde / descarte)');
  assert.equal(nombreConProposito('Cuarentena', 'cuarentena'), 'Cuarentena');
  assert.equal(nombreConProposito('Línea A', null), 'Línea A');
});
