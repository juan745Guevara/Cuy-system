// Issue #69: una sola tabla de permisos, igual en frontend y backend, y usada por las pantallas.
// Node 24 ejecuta los .ts directamente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as front from '../src/lib/permisos.ts';
import * as back from '../../backend/src/shared/auth/permisos.ts';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const vistas = readdirSync(join(SRC, 'views')).filter((f) => f.endsWith('.tsx'));

test('la tabla del frontend es igual a la del backend', () => {
  assert.deepEqual([...front.ROLES], [...back.ROLES]);
  const ordenar = (t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, [...v].sort()]).sort());
  assert.deepEqual(ordenar(front.PERMISOS), ordenar(back.PERMISOS));
});

test('qué pantallas puede abrir cada rol', () => {
  const ve = (rol, ruta) => front.puedeVerRuta(rol, ruta);
  // Superadmin: solo cuentas y granjas.
  assert.ok(ve('superadmin', '/usuarios') && ve('superadmin', '/granjas'));
  for (const r of ['/dashboard', '/partos', '/ventas', '/auditoria', '/jaulas']) assert.ok(!ve('superadmin', r), r);
  // Admin: todo menos crear granjas.
  for (const r of ['/dashboard', '/ventas', '/auditoria', '/usuarios', '/catalogos']) assert.ok(ve('admin', r), r);
  assert.ok(!ve('admin', '/granjas'));
  // Encargado y supervisor: operación y ventas; sin usuarios ni auditoría.
  for (const rol of ['encargado', 'supervisor']) {
    for (const r of ['/dashboard', '/partos', '/ventas', '/jaulas']) assert.ok(ve(rol, r), `${rol} ${r}`);
    for (const r of ['/usuarios', '/auditoria']) assert.ok(!ve(rol, r), `${rol} ${r}`);
  }
  // Auxiliar: no ve ventas.
  assert.ok(ve('auxiliar', '/pesajes') && !ve('auxiliar', '/ventas'));
  assert.equal(front.inicioDe('superadmin'), '/usuarios');
  assert.equal(front.inicioDe('encargado'), '/dashboard');
});

test('ninguna pantalla decide permisos comparando el rol a mano', () => {
  // Usuarios.tsx y Granjas.tsx tratan al superadmin como dato (no se edita a sí mismo, etc.).
  const permitidas = new Set(['Usuarios.tsx', 'Granjas.tsx']);
  const aMano = vistas
    .filter((f) => !permitidas.has(f))
    .flatMap((f) =>
      readFileSync(join(SRC, 'views', f), 'utf8')
        .split('\n')
        .flatMap((l, i) => (/rol\s*===\s*'(admin|encargado|supervisor|auxiliar)'/.test(l) ? [`${f}:${i + 1}`] : [])),
    );
  assert.deepEqual(aMano, []);
});

test('toda pantalla que registra, edita o anula consulta la tabla de permisos', () => {
  const sinPermiso = vistas.filter((f) => {
    const s = readFileSync(join(SRC, 'views', f), 'utf8');
    const escribe = /api\.(post|patch|put|delete)\(/.test(s);
    const consulta = /<SoloSi\b|usePuede\(\)|puede\(user\?\.rol/.test(s);
    return escribe && !consulta && !['Login.tsx', 'SeleccionGranja.tsx'].includes(f);
  });
  // Usuarios y Granjas solo las abren quienes pueden administrarlas (RoleGate).
  assert.deepEqual(sinPermiso.filter((f) => !['Usuarios.tsx', 'Granjas.tsx'].includes(f)), []);
});

test('el menú, los hubs y la protección de rutas usan la tabla', () => {
  const leer = (p) => readFileSync(join(SRC, p), 'utf8');
  assert.match(leer('components/RoleGate.tsx'), /puedeVerRuta/);
  assert.match(leer('components/Hub.tsx'), /puedeVerRuta/);
  assert.match(leer('components/Layout.tsx'), /puedeVerRuta/);
  assert.doesNotMatch(leer('lib/rutas.ts'), /soloAdmin/);
});
