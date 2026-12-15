import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SECCIONES, SECCION_DE, RUTAS_PRINCIPALES, seccionDeRuta } from '../src/lib/rutas.ts';

const APP = fileURLToPath(new URL('../src/app/(app)/', import.meta.url));

/** Rutas que existen como página en app/(app). */
function paginas(dir = APP, base = '') {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...paginas(p, `${base}/${n}`));
    else if (n === 'page.tsx' && base) out.push(base);
  }
  return out;
}

test('cada ruta declarada tiene su página, y cada página está declarada', () => {
  const declaradas = [...RUTAS_PRINCIPALES, ...Object.keys(SECCION_DE)].sort();
  assert.deepEqual(declaradas, [...new Set(declaradas)], 'una ruta está declarada dos veces');
  assert.deepEqual(paginas().sort(), declaradas);
});

test('cada tarjeta tiene su ícono', () => {
  const iconos = readFileSync(new URL('../src/components/IconoRuta.tsx', import.meta.url), 'utf8');
  for (const t of SECCIONES.flatMap((s) => s.tarjetas)) {
    assert.ok(iconos.includes(`'${t.icono}': (`), `falta el ícono «${t.icono}» de ${t.path}`);
  }
});

test('la sección activa y el «Volver a…» salen de la misma lista', () => {
  assert.equal(seccionDeRuta('/eventos'), '/eventos');
  assert.equal(seccionDeRuta('/partos'), '/eventos');
  assert.equal(seccionDeRuta('/alertas'), '/eventos');
  assert.equal(seccionDeRuta('/alertas/plazos'), '/configuracion');
  assert.equal(seccionDeRuta('/granjas'), '/configuracion');
  assert.equal(seccionDeRuta('/granjas-panel'), '/granjas-panel');
  assert.equal(seccionDeRuta('/jaulas'), '/granjas-panel');
  assert.equal(seccionDeRuta('/no-existe'), null);
  assert.equal(SECCION_DE['/cambios-categoria'], '/registro');
});
