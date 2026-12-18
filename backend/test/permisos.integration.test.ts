/**
 * Issue #69: cada endpoint responde 403 a los roles que no tienen permiso, y no rechaza por
 * rol a los que sí lo tienen. Levanta la API completa sobre la base de prueba, recorre todas
 * las rutas registradas en NestJS y llama a cada una con los cinco roles.
 *
 * El permiso esperado sale del decorador @Roles de cada ruta, que a su vez sale de
 * src/shared/auth/permisos.ts (lo verifica permisos.unit.test.ts). Aquí se comprueba que
 * los guards lo hacen cumplir de verdad, incluido el alcance del superadmin.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { abrirBase, opts, url } from './support/db';

const ROLES = ['superadmin', 'admin', 'encargado', 'supervisor', 'auxiliar'] as const;
const RECHAZO_POR_ROL = 'No tiene permiso para esta acción';
const RECHAZO_SUPERADMIN = 'La cuenta superadmin solo puede administrar usuarios y granjas';
const SUPERADMIN_PERMITIDO = [/^\/auth(\/|$)/, /^\/users(\/|$)/, /^\/farms(\/|$)/, /^\/species(\/|$)/];
const VERBOS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];

let app: INestApplication;
let base = '';
let cerrar: () => Promise<void>;
const tokens: Record<string, string> = {};
let rutas: Array<{ metodo: string; ruta: string; roles: string[] | null }> = [];

before(async () => {
  if (!url) return;
  let pool: any;
  ({ pool, cerrar } = await abrirBase());
  const bcrypt = (await import('bcryptjs')).default;
  const hash = await bcrypt.hash('Clave123!', 4);
  for (const rol of ROLES) {
    await pool.query('INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ($1,$2,$3,$1)', [rol, `${rol}@test`, hash]);
  }
  await pool.query("INSERT INTO especies (nombre) VALUES ('cuyes'); INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);");
  await pool.query("INSERT INTO usuario_granjas (id_usuario,id_granja) SELECT id, 1 FROM usuarios WHERE rol <> 'superadmin'");

  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET ||= 'secreto-de-prueba';
  const { NestFactory, ModulesContainer } = await import('@nestjs/core');
  const { ValidationPipe } = await import('@nestjs/common');
  const { PATH_METADATA, METHOD_METADATA } = await import('@nestjs/common/constants');
  const { ROLES_KEY } = await import('../src/shared/decorators/roles.decorator');
  const { AppModule } = await import('../src/app.module');
  app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('api/v1');
  await app.listen(0);
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1`;

  // Rutas y roles tal como los registró NestJS.
  const limpia = (p: string) => p.replace(/^\/+|\/+$/g, '');
  const vistas = new Set<string>();
  for (const modulo of app.get(ModulesContainer).values()) {
    for (const envoltura of modulo.controllers.values()) {
      const clase = envoltura.metatype as any;
      if (!clase?.prototype) continue;
      const prefijo = limpia(Reflect.getMetadata(PATH_METADATA, clase) || '');
      for (const nombre of Object.getOwnPropertyNames(clase.prototype)) {
        const metodo = clase.prototype[nombre];
        if (nombre === 'constructor' || typeof metodo !== 'function') continue;
        const verbo = Reflect.getMetadata(METHOD_METADATA, metodo);
        const sub = Reflect.getMetadata(PATH_METADATA, metodo);
        if (verbo === undefined || sub === undefined) continue;
        const ruta = '/' + [prefijo, limpia(sub)].filter(Boolean).join('/');
        const clave = `${VERBOS[verbo]} ${ruta}`;
        if (vistas.has(clave)) continue;
        vistas.add(clave);
        const roles = Reflect.getMetadata(ROLES_KEY, metodo) ?? Reflect.getMetadata(ROLES_KEY, clase) ?? null;
        rutas.push({ metodo: VERBOS[verbo], ruta, roles });
      }
    }
  }

  for (const rol of ROLES) {
    const r = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: `${rol}@test`, password: 'Clave123!' }),
    });
    tokens[rol] = (await r.json()).token;
  }
});

after(async () => {
  await app?.close();
  await cerrar?.();
});

/** ¿Debe rechazar por permisos a este rol? */
function rechazaria(rol: string, ruta: string, roles: string[] | null): boolean {
  if (ruta.startsWith('/auth')) return false;
  if (rol === 'superadmin' && !SUPERADMIN_PERMITIDO.some((re) => re.test(ruta))) return true;
  return !!roles && !roles.includes(rol);
}

test('todas las rutas de la API están en el recorrido', opts, () => {
  assert.ok(rutas.length >= 90, `solo se encontraron ${rutas.length} rutas`);
  assert.ok(rutas.some((r) => r.metodo === 'POST' && r.ruta === '/cuyes/sales'));
});

test('cada ruta responde 403 a los roles sin permiso y no a los demás', opts, async () => {
  const errores: string[] = [];
  for (const { metodo, ruta, roles } of rutas) {
    if (ruta === '/auth/login' || ruta.startsWith('/api/health')) continue;
    const real = ruta.replace(/:\w+/g, '999999');
    for (const rol of ROLES) {
      const res = await fetch(base + real, {
        method: metodo,
        headers: {
          authorization: `Bearer ${tokens[rol]}`,
          'x-farm-id': '1',
          'x-species-id': '1',
          'content-type': 'application/json',
        },
        body: metodo === 'GET' ? undefined : '{}',
      });
      const cuerpo: any = await res.json().catch(() => ({}));
      const mensaje = String(cuerpo?.error ?? cuerpo?.message ?? '');
      const porRol = res.status === 403 && (mensaje === RECHAZO_POR_ROL || mensaje === RECHAZO_SUPERADMIN);
      const esperado = rechazaria(rol, ruta, roles);
      if (esperado !== porRol) {
        errores.push(`${metodo} ${ruta} como ${rol}: ${res.status} ${mensaje} (se esperaba ${esperado ? '403' : 'acceso'})`);
      }
    }
  }
  assert.deepEqual(errores, []);
});
