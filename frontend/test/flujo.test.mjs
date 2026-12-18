import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FASES, fasesVisibles, nombreDelMes } from '../src/lib/flujo.ts';
import { RUTAS_PRINCIPALES, SECCION_DE, seccionDeRuta } from '../src/lib/rutas.ts';

test('cada paso del flujo lleva a una pantalla declarada y con ícono', () => {
  const declaradas = new Set([...RUTAS_PRINCIPALES, ...Object.keys(SECCION_DE)]);
  const iconos = readFileSync(new URL('../src/components/IconoRuta.tsx', import.meta.url), 'utf8');
  for (const p of FASES.flatMap((f) => f.pasos)) {
    assert.ok(declaradas.has(p.path), `${p.path} no está en lib/rutas.ts`);
    assert.ok(SECCION_DE[p.path] || iconos.includes(`'${p.path.slice(1)}': (`), `${p.path} no tiene ícono`);
  }
});

test('el flujo tiene las tres fases del resumen y es una sección propia', () => {
  assert.deepEqual(FASES.map((f) => f.id), ['fase_crianza', 'fase_reproduccion', 'fase_ventas']);
  assert.equal(seccionDeRuta('/flujo'), '/flujo');
});

test('sin acceso a ventas no se muestra la fase de ventas', () => {
  assert.deepEqual(fasesVisibles(false).map((f) => f.id), ['fase_crianza', 'fase_reproduccion']);
  assert.deepEqual(fasesVisibles(true), FASES);
});

test('nombre del mes en español', () => {
  assert.equal(nombreDelMes('2026-12'), 'diciembre de 2026');
  assert.equal(nombreDelMes(''), '');
});
