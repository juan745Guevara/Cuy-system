import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INICIO,
  PERMISOS,
  ROLES,
  RUTAS_RESTRINGIDAS,
  necesitaGranja,
  puede,
  puedeEditarCuenta,
  rolesQueCrea,
  rutaPermitida,
} from '../src/lib/permisos.ts';
import { RUTAS_PRINCIPALES, SECCION_DE } from '../src/lib/rutas.ts';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

/** Matriz de docs/actores.md (sección 4): S superadmin, A admin, E encargado, V supervisor, X auxiliar. */
const LETRA = { superadmin: 'S', admin: 'A', encargado: 'E', supervisor: 'V', auxiliar: 'X' };
const MATRIZ = {
  'animales.editar': 'SAE',
  'categorias.confirmar': 'SAE',
  'ciclo.registrar': 'SAE',
  'pesajes.registrar': 'SAEX',
  'tratamientos.registrar': 'SAEX',
  'tratamientos.terminar': 'SAE',
  'traslados.registrar': 'SAEX',
  'transferencias.registrar': 'SAV',
  'mortalidad.registrar': 'SAE',
  'mortalidad.anular': 'SAE',
  'ventas.ver': 'SAEV',
  'ventas.registrar': 'SAE',
  'ventas.anular': 'SAE',
  'conteos.registrar': 'SAE',
  'consolidado.ver': 'SAV',
  'excel.exportar': 'SAEV',
  'alertas.descartar': 'SAE',
  'plazos.configurar': 'SA',
  'ranking.configurar': 'SA',
  'ranking.marcar': 'SAE',
  'catalogos.editar': 'SA',
  'estructura.editar': 'SA',
  'granjas.ver': 'SA',
  'granjas.editar': 'S',
  'usuarios.administrar': 'SA',
  'auditoria.ver': 'SAV',
};

const RUTAS = [...RUTAS_PRINCIPALES, ...Object.keys(SECCION_DE)];
const bloqueadas = (rol) => RUTAS.filter((r) => !rutaPermitida(rol, r)).sort();

function archivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return archivos(p);
    return /\.tsx?$/.test(n) ? [p] : [];
  });
}

test('la tabla de permisos es la de docs/actores.md', () => {
  assert.deepEqual(Object.keys(PERMISOS).sort(), Object.keys(MATRIZ).sort());
  for (const [accion, letras] of Object.entries(MATRIZ)) {
    for (const rol of ROLES) {
      assert.equal(puede(rol, accion), letras.includes(LETRA[rol]), `${rol} · ${accion}`);
    }
  }
});

test('cada rol ve solo sus pantallas', () => {
  assert.deepEqual(bloqueadas('superadmin'), []);
  assert.deepEqual(bloqueadas('admin'), []);
  assert.deepEqual(bloqueadas('encargado'), ['/alertas/plazos', '/auditoria', '/granjas', '/usuarios']);
  assert.deepEqual(bloqueadas('supervisor'), ['/alertas/plazos', '/granjas', '/usuarios']);
  assert.deepEqual(bloqueadas('auxiliar'), ['/alertas/plazos', '/auditoria', '/granjas', '/usuarios', '/ventas']);
});

test('una ruta restringida cubre sus subrutas, no las que solo empiezan igual', () => {
  assert.equal(rutaPermitida('encargado', '/usuarios/5'), false);
  assert.equal(rutaPermitida('encargado', '/granjas-panel'), true);
  assert.equal(rutaPermitida('encargado', '/alertas'), true);
});

test('las rutas restringidas existen y el inicio está permitido para todos', () => {
  for (const ruta of Object.keys(RUTAS_RESTRINGIDAS)) assert.ok(RUTAS.includes(ruta), ruta);
  for (const rol of ROLES) assert.ok(rutaPermitida(rol, INICIO), rol);
});

test('sin rol, o con uno desconocido, no se permite nada', () => {
  for (const rol of [undefined, null, '', 'otro']) {
    assert.equal(rutaPermitida(rol, INICIO), false);
    for (const accion of Object.keys(PERMISOS)) assert.equal(puede(rol, accion), false);
  }
});

test('solo el superadmin administra cuentas y granjas sin elegir granja', () => {
  for (const ruta of ['/configuracion', '/usuarios', '/granjas']) {
    for (const rol of ROLES) assert.equal(necesitaGranja(rol, ruta), rol !== 'superadmin', `${rol} ${ruta}`);
  }
  assert.equal(necesitaGranja('superadmin', '/dashboard'), true);
});

test('nadie crea ni edita cuentas de igual o mayor rol', () => {
  assert.deepEqual(rolesQueCrea('superadmin'), ['admin', 'encargado', 'supervisor', 'auxiliar']);
  assert.deepEqual(rolesQueCrea('admin'), ['encargado', 'supervisor', 'auxiliar']);
  for (const rol of ['encargado', 'supervisor', 'auxiliar']) assert.deepEqual(rolesQueCrea(rol), []);

  const admin = { id: 2, rol: 'admin' };
  assert.equal(puedeEditarCuenta(admin, { id: 9, rol: 'encargado', created_by: 2 }), true);
  assert.equal(puedeEditarCuenta(admin, { id: 9, rol: 'encargado', created_by: 3 }), false);
  assert.equal(puedeEditarCuenta(admin, { id: 2, rol: 'admin', created_by: 1 }), false);
  assert.equal(puedeEditarCuenta({ id: 1, rol: 'superadmin' }, admin), true);
  assert.equal(puedeEditarCuenta({ id: 3, rol: 'encargado' }, { id: 9, rol: 'auxiliar', created_by: 3 }), false);
});

test('las pantallas no comparan roles por su cuenta: usan lib/permisos.ts', () => {
  // Usuarios.tsx distingue al superadmin por los módulos de especie, que no son un permiso.
  const fuera = archivos(SRC).filter(
    (f) =>
      !/lib[\\/]permisos\.ts$|views[\\/]Usuarios\.tsx$/.test(f) &&
      /\.rol\s*[!=]==|['"](superadmin|encargado|auxiliar)['"]/.test(readFileSync(f, 'utf8')),
  );
  assert.deepEqual(fuera, []);
});
