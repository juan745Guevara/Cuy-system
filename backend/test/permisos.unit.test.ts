/**
 * Issue #69: los permisos salen de una sola tabla (src/shared/auth/permisos.ts).
 * Estas pruebas no necesitan base de datos: leen los controladores y la tabla.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PERMISOS, ROLES, puede } from '../src/shared/auth/permisos';

const SRC = path.join(__dirname, '../src');
const controladores = (dir = SRC): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return controladores(p);
    return e.name.endsWith('.controller.ts') ? [p] : [];
  });

/** Cada endpoint de cada controlador, con sus decoradores. */
function endpoints() {
  const lista: Array<{ archivo: string; metodo: string; bloque: string; claseConRoles: boolean }> = [];
  for (const f of controladores()) {
    const s = fs.readFileSync(f, 'utf8');
    const i = s.indexOf('export class');
    const cabecera = s.slice(0, i);
    const cuerpo = s.slice(i);
    const claseConRoles = /@UseGuards\([^)]*RolesGuard/.test(cabecera);
    const inicios = [...cuerpo.matchAll(/@(Get|Post|Patch|Put|Delete)\(/g)].map((m) => m.index!);
    inicios.push(cuerpo.length);
    for (let k = 0; k < inicios.length - 1; k++) {
      const bloque = cuerpo.slice(inicios[k], inicios[k + 1]);
      lista.push({ archivo: path.relative(SRC, f), metodo: bloque.match(/@(\w+)\(/)![1], bloque, claseConRoles });
    }
  }
  return lista;
}

test('ningún controlador escribe roles a mano: todos usan PERMISOS', () => {
  const aMano = endpoints().filter((e) => /@Roles\(\s*'/.test(e.bloque));
  assert.deepEqual(aMano.map((e) => `${e.archivo}: ${e.bloque.split('\n')[0]}`), []);
});

test('todo endpoint que escribe (salvo iniciar y cerrar sesión) exige un permiso con RolesGuard', () => {
  const sinPermiso = endpoints().filter((e) => {
    if (e.metodo === 'Get') return false;
    if (e.archivo.endsWith('auth.controller.ts')) return false;
    const conPermiso = /@Roles\(\.\.\.PERMISOS\.\w+\)/.test(e.bloque);
    const conGuard = e.claseConRoles || /@UseGuards\([^)]*RolesGuard/.test(e.bloque);
    return !(conPermiso && conGuard);
  });
  assert.deepEqual(sinPermiso.map((e) => `${e.archivo}: ${e.bloque.split('\n')[0]}`), []);
});

test('cada acción usada por un controlador existe en la tabla', () => {
  const usadas = new Set(endpoints().flatMap((e) => [...e.bloque.matchAll(/PERMISOS\.(\w+)/g)].map((m) => m[1])));
  for (const a of usadas) assert.ok(a in PERMISOS, `PERMISOS.${a} no existe`);
});

test('la tabla solo usa los cinco roles del sistema', () => {
  for (const [accion, roles] of Object.entries(PERMISOS)) {
    for (const r of roles) assert.ok((ROLES as readonly string[]).includes(r), `${accion}: rol desconocido ${r}`);
  }
});

test('el superadmin solo administra usuarios y granjas', () => {
  const suyas = Object.keys(PERMISOS).filter((a) => puede('superadmin', a as keyof typeof PERMISOS));
  assert.deepEqual(suyas.sort(), ['granjas_administrar', 'granjas_asignar_usuarios', 'usuarios_administrar']);
});

test('reglas de docs/actores.md: encargado, supervisor y auxiliar', () => {
  // Encargado: registra el ciclo, no configura áreas, jaulas ni catálogos, ni ve la auditoría.
  for (const a of ['reproduccion_registrar', 'ventas_registrar', 'mortalidad_registrar', 'animales_registrar'] as const) {
    assert.ok(puede('encargado', a), a);
  }
  for (const a of ['estructura_administrar', 'catalogos_administrar', 'auditoria', 'usuarios_administrar'] as const) {
    assert.ok(!puede('encargado', a), a);
  }
  // Supervisor: consulta, exporta, ve el consolidado y autoriza transferencias; no registra el ciclo.
  for (const a of ['consultar', 'reportes_exportar', 'consolidado_consultar', 'transferencias_registrar', 'ventas_consultar'] as const) {
    assert.ok(puede('supervisor', a), a);
  }
  for (const a of ['reproduccion_registrar', 'ventas_registrar', 'pesajes_registrar', 'auditoria'] as const) {
    assert.ok(!puede('supervisor', a), a);
  }
  // Auxiliar: pesajes, sanidad y traslados; no vende, no ve ventas ni exporta.
  for (const a of ['pesajes_registrar', 'sanidad_registrar', 'traslados_registrar'] as const) assert.ok(puede('auxiliar', a), a);
  for (const a of ['ventas_consultar', 'ventas_registrar', 'reportes_exportar', 'mortalidad_registrar', 'reproduccion_registrar'] as const) {
    assert.ok(!puede('auxiliar', a), a);
  }
});
