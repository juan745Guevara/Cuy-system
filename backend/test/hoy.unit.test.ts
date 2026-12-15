import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hoyEnZona } from '../src/shared/kernel/hoy.kernel';

test('a las 20:00 de Lima sigue siendo el mismo día aunque en UTC ya sea mañana', () => {
  const ahora = new Date('2026-12-16T01:00:00Z'); // 20:00 del 15 en Lima
  assert.equal(hoyEnZona(ahora, 'America/Lima'), '2026-12-15');
  assert.equal(hoyEnZona(ahora, 'UTC'), '2026-12-16');
});

test('una zona inválida usa Lima en lugar de fallar', () => {
  assert.equal(hoyEnZona(new Date('2026-12-16T01:00:00Z'), 'Zona/Inexistente'), '2026-12-15');
});
