import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contieneTexto, enRango, filtrosActivos, normalizar, textoResultados } from '../src/lib/filtros.ts';

/** Issue #64: filtros iguales en todas las pantallas y «Limpiar filtros». */

const INICIALES = { texto: '', estado: 'activo', desde: '', hasta: '' };

test('cuenta los filtros que difieren de su valor inicial', () => {
  assert.equal(filtrosActivos(INICIALES, INICIALES), 0);
  assert.equal(filtrosActivos({ ...INICIALES, texto: 'UH0' }, INICIALES), 1);
  // «Todos» en estado también es un filtro si al entrar la pantalla mostraba solo los activos.
  assert.equal(filtrosActivos({ ...INICIALES, estado: '', desde: '2026-01-01' }, INICIALES), 2);
  // Limpiar es volver a los iniciales: no queda ninguno activo.
  assert.equal(filtrosActivos({ ...INICIALES }, INICIALES), 0);
});

test('la búsqueda ignora tildes, mayúsculas y espacios de los extremos', () => {
  assert.equal(normalizar('  Perú '), 'peru');
  assert.ok(contieneTexto('peru', 'Raza Perú'));
  assert.ok(contieneTexto('um2', 'UH01', 'UM24'));
  assert.ok(!contieneTexto('xx', 'UH01', null, undefined));
  assert.ok(contieneTexto('', null), 'sin búsqueda todo coincide');
});

test('el rango de fechas incluye ambos extremos y acepta fechas ISO completas', () => {
  assert.ok(enRango('2026-03-02T00:00:00.000Z', '2026-03-02', '2026-03-02'));
  assert.ok(enRango('2026-03-02', '', '2026-03-05'));
  assert.ok(!enRango('2026-03-06', '', '2026-03-05'));
  assert.ok(!enRango('2026-03-01', '2026-03-02', ''));
  assert.ok(enRango(null, '', ''), 'sin rango todo coincide');
  assert.ok(!enRango(null, '2026-03-01', ''), 'con rango, sin fecha queda fuera');
});

test('el contador dice resultado o resultados', () => {
  assert.equal(textoResultados(1), '1 resultado');
  assert.equal(textoResultados(0), '0 resultados');
});

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const pantallas = readdirSync(join(SRC, 'views'))
  .filter((n) => n.endsWith('.tsx'))
  .map((n) => [n, readFileSync(join(SRC, 'views', n), 'utf8')]);

test('ninguna pantalla necesita un botón «Filtrar» para aplicar los filtros', () => {
  const con = pantallas.filter(([, t]) => />\s*Filtrar\s*</.test(t)).map(([n]) => n);
  assert.deepEqual(con, []);
});

test('cada barra de filtros ofrece «Limpiar filtros»', () => {
  const sinLimpiar = pantallas.flatMap(([n, t]) =>
    [...t.matchAll(/<BarraFiltros\b[^>]*>/g)].filter((m) => !/onLimpiar=/.test(m[0])).map(() => n),
  );
  assert.deepEqual(sinLimpiar, []);
  const usan = pantallas.filter(([, t]) => t.includes('<BarraFiltros')).map(([n]) => n.replace('.tsx', ''));
  for (const p of ['Animales', 'Sanidad', 'Alertas', 'Auditoria', 'Ventas', 'Mortalidad', 'Partos', 'Destetes', 'Movimientos', 'Usuarios', 'Jaulas']) {
    assert.ok(usan.includes(p), `${p} no usa la barra de filtros`);
  }
});
