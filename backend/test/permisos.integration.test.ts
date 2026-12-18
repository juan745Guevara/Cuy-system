import 'reflect-metadata';
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as jwt from 'jsonwebtoken';
import type { INestApplication } from '@nestjs/common';
import type { Pool } from 'pg';
import { Module, RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { abrirBase, opts, url } from './support/db';
import { PrismaModule } from '../src/shared/prisma/prisma.module';
import { SharedDepsModule } from '../src/shared/deps/shared-deps.module';
import { PlatformModule } from '../src/platform/platform.module';
import { CuyesModule } from '../src/cuyes/cuyes.module';
import { ROLES, type Rol } from '../src/shared/auth/roles';

/** La API completa sin el límite de peticiones, que cortaría el recorrido de rutas × roles. */
@Module({ imports: [PrismaModule, SharedDepsModule, PlatformModule, CuyesModule] })
class ApiDePrueba {}

const TODOS: readonly Rol[] = ROLES;
const SA: Rol[] = ['superadmin'];
const SA_A: Rol[] = ['superadmin', 'admin'];
const SA_A_E: Rol[] = ['superadmin', 'admin', 'encargado'];
const SA_A_S: Rol[] = ['superadmin', 'admin', 'supervisor'];
const SIN_AUX: Rol[] = ['superadmin', 'admin', 'encargado', 'supervisor'];
const SIN_SUP: Rol[] = ['superadmin', 'admin', 'encargado', 'auxiliar'];

/** docs/actores.md, sección 4. Se escribe aparte de src/shared/auth/roles.ts para detectar cambios allí. */
const MATRIZ: Record<string, readonly Rol[]> = {
  'GET /animals': TODOS,
  'GET /animals/next-code': TODOS,
  'GET /animals/search/:codigo': TODOS,
  'POST /animals': SA_A_E,
  'PATCH /animals/:id': SA_A_E,
  'GET /cuyes/catalogs/transitions': TODOS,
  'POST /cuyes/catalogs/transitions/apply': SA_A_E,

  'GET /cuyes/breedings': TODOS,
  'GET /cuyes/breedings/breeding-females/:id': TODOS,
  'GET /cuyes/breedings/breeding-males/:id': TODOS,
  'GET /cuyes/breedings/cage/:id/females': TODOS,
  'POST /cuyes/breedings': SA_A_E,
  'POST /cuyes/breedings/breeding-females': SA_A_E,
  'POST /cuyes/breedings/breeding-males': SA_A_E,
  'POST /cuyes/breedings/:id/close': SA_A_E,
  'PATCH /cuyes/breedings/:id/females/:femaleId': SA_A_E,
  'GET /cuyes/births': TODOS,
  'POST /cuyes/births': SA_A_E,
  'GET /cuyes/weanings': TODOS,
  'GET /cuyes/weanings/births/:id/pups': TODOS,
  'POST /cuyes/weanings': SA_A_E,

  'GET /weighings/ranges': TODOS,
  'GET /weighings/average': TODOS,
  'GET /weighings/animal/:id_animal': TODOS,
  'POST /weighings': SIN_SUP,
  'POST /weighings/batch': SIN_SUP,
  'PUT /weighings/ranges': SA_A,
  'GET /treatments': TODOS,
  'GET /treatments/in-progress': TODOS,
  'POST /treatments': SIN_SUP,
  'PATCH /treatments/:id/complete': SA_A_E,

  'GET /cuyes/movements': TODOS,
  'GET /cuyes/movements/overcapacity': TODOS,
  'GET /cuyes/movements/out-of-area': TODOS,
  'GET /cuyes/movements/animal/:id_animal': TODOS,
  'GET /cuyes/movements/cage/:cage_id': TODOS,
  'POST /cuyes/movements/relocate': SIN_SUP,
  'GET /cuyes/movements/destination-cages/:farm_id': SA_A_S,
  'POST /cuyes/movements/transfer': SA_A_S,

  'GET /mortality': TODOS,
  'POST /mortality': SA_A_E,
  'POST /audit/void/mortality/:id': SA_A_E,
  'GET /cuyes/sales': SIN_AUX,
  'GET /cuyes/sales/discards': SIN_AUX,
  'POST /cuyes/sales': SA_A_E,
  'POST /cuyes/sales/discards': SA_A_E,
  'POST /audit/void/sale/:id': SA_A_E,

  'GET /cuyes/inventory/population': TODOS,
  'GET /cuyes/inventory/monthly-summary': TODOS,
  'GET /cuyes/inventory/by-area': TODOS,
  'GET /cuyes/inventory/by-category-area': TODOS,
  'GET /cuyes/inventory/counts': TODOS,
  'POST /cuyes/inventory/counts': SA_A_E,
  'GET /cuyes/inventory/consolidated': SA_A_S,
  'GET /cuyes/procesos/resumen': TODOS,
  'GET /cuyes/reports/females': SIN_AUX,
  'GET /cuyes/reports/males': SIN_AUX,
  'GET /cuyes/reports/monthly-inventory': SIN_AUX,
  'GET /cuyes/reports/animals': SIN_AUX,
  'GET /cuyes/reports/consolidated': SA_A_S,

  'GET /cuyes/alerts': TODOS,
  'GET /cuyes/alerts/config': TODOS,
  'POST /cuyes/alerts/discard': SA_A_E,
  'PUT /cuyes/alerts/config': SA_A,
  'GET /cuyes/ranking': TODOS,
  'GET /cuyes/ranking/config': TODOS,
  'PUT /cuyes/ranking/config': SA_A,
  'POST /cuyes/ranking/:id_animal/mark': SA_A_E,

  'GET /cuyes/catalogs/breeds': TODOS,
  'GET /cuyes/catalogs/categories': TODOS,
  'POST /cuyes/catalogs/breeds': SA_A,
  'POST /cuyes/catalogs/categories': SA_A,
  'PATCH /cuyes/catalogs/breeds/:id/deactivate': SA_A,
  'PATCH /cuyes/catalogs/categories/:id/deactivate': SA_A,
  'GET /areas': TODOS,
  'GET /areas/summary': TODOS,
  'POST /areas': SA_A,
  'PATCH /areas/:id': SA_A,
  'PATCH /areas/:id/deactivate': SA_A,
  'GET /recintos': TODOS,
  'GET /recintos/occupancy': TODOS,
  'GET /recintos/:id/animals': TODOS,
  'POST /recintos': SA_A,
  'PATCH /recintos/:id': SA_A,
  'PATCH /recintos/:id/deactivate': SA_A,

  'GET /farms': SA_A,
  'POST /farms': SA,
  'PATCH /farms/:id': SA,
  'PATCH /farms/:id/deactivate': SA,
  'PUT /farms/:id/users': SA_A,
  'GET /users': SA_A,
  'POST /users': SA_A,
  'PATCH /users/:id': SA_A,
  'GET /species': TODOS,
  'GET /audit': SA_A_S,
  'GET /auth/me': TODOS,
  'POST /auth/logout': TODOS,
};
const SIN_PERMISO = 'No tiene permiso para esta acción';
/** Rutas sin sesión. */
const PUBLICAS = ['POST /auth/login'];

let app: INestApplication;
let base = '';
let pool: Pool;
let cerrar: () => Promise<void>;
const secretoAnterior = process.env.JWT_SECRET;
const dbAnterior = process.env.DATABASE_URL;

/** Usuarios 1 a 5, en el orden de ROLES. Todos menos el superadmin trabajan en la granja 1. */
const idDe = (rol: Rol) => ROLES.indexOf(rol) + 1;
const token = (id: number, rol: Rol) =>
  jwt.sign({ id, rol, email: `${rol}@test`, nombre: rol }, process.env.JWT_SECRET as string);

async function pedir(rol: Rol, ruta: string, { body, granja = 1, id = idDe(rol) }: { body?: unknown; granja?: number; id?: number } = {}) {
  const [metodo, path] = ruta.split(' ');
  const res = await fetch(`${base}${path.replace(/:\w+/g, '999999')}`, {
    method: metodo,
    headers: {
      authorization: `Bearer ${token(id, rol)}`,
      'content-type': 'application/json',
      'x-farm-id': String(granja),
      'x-species-id': '1',
    },
    ...(metodo === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
  });
  const texto = await res.text();
  let datos: any = texto;
  try {
    datos = JSON.parse(texto);
  } catch {
    /* los Excel no son JSON */
  }
  return { status: res.status, datos };
}

/** Rutas que declaran los controladores, para que ninguna quede fuera de la matriz. */
function rutasDeclaradas(): string[] {
  const rutas: string[] = [];
  for (const modulo of [PlatformModule, CuyesModule]) {
    for (const ctrl of Reflect.getMetadata('controllers', modulo)) {
      const prefijo = Reflect.getMetadata('path', ctrl);
      for (const nombre of Object.getOwnPropertyNames(ctrl.prototype)) {
        if (nombre === 'constructor') continue;
        const fn = ctrl.prototype[nombre];
        const path = typeof fn === 'function' ? Reflect.getMetadata('path', fn) : undefined;
        if (path === undefined) continue;
        const metodo = RequestMethod[Reflect.getMetadata('method', fn)];
        rutas.push(`${metodo} /${[prefijo, path].filter((p) => p && p !== '/').join('/')}`);
      }
    }
  }
  return rutas;
}

before(async () => {
  if (!url) return;
  process.env.JWT_SECRET = 'secreto-de-prueba';
  process.env.DATABASE_URL = url;
  ({ pool, cerrar } = await abrirBase());
  app = await NestFactory.create(ApiDePrueba, { logger: false });
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});

after(async () => {
  await app?.close();
  await cerrar?.();
  if (secretoAnterior === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = secretoAnterior;
  if (dbAnterior === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = dbAnterior;
});

beforeEach(async () => {
  if (!url) return;
  await pool.query('TRUNCATE usuarios, especies, granjas, audit_log RESTART IDENTITY CASCADE');
  for (const rol of ROLES) {
    await pool.query(`INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ($1,$2,'hash-secreto',$1)`, [rol, `${rol}@test`]);
  }
  await pool.query(`
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G1',1),('G2',1),('G3',1);
    INSERT INTO usuario_granjas (id_usuario,id_granja) SELECT id,1 FROM usuarios WHERE rol <> 'superadmin';
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'recria');
    INSERT INTO recintos (id_granja,codigo) VALUES (1,'J1'),(2,'J2'),(3,'J3');
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_categoria,id_recinto) VALUES (1,'A1','A1','H',1,1);
  `);
});

test('cada ruta de la API está en la matriz de permisos', opts, () => {
  assert.deepEqual(rutasDeclaradas().sort(), [...Object.keys(MATRIZ), ...PUBLICAS].sort());
});

for (const rol of ROLES) {
  test(`${rol}: 403 en lo que su rol no permite y acceso a lo demás`, opts, async () => {
    const fallas: string[] = [];
    for (const [ruta, permitidos] of Object.entries(MATRIZ)) {
      const { status, datos } = await pedir(rol, ruta);
      // El 403 por alcance (la granja 999999 no es suya) lleva otro mensaje: aquí solo importa el del rol.
      const rechazadoPorRol = status === 403 && datos?.error === SIN_PERMISO;
      if (!permitidos.includes(rol)) {
        if (!rechazadoPorRol) fallas.push(`${ruta}: esperaba 403, respondió ${status}`);
      } else if (rechazadoPorRol || status === 401 || status >= 500) {
        fallas.push(`${ruta}: debía permitirse, respondió ${status} ${datos?.error ?? ''}`);
      }
    }
    assert.deepEqual(fallas, []);
  });
}

test('el alcance se respeta: solo el superadmin entra a una granja que no tiene asignada', opts, async () => {
  for (const rol of ROLES) {
    const { status } = await pedir(rol, 'GET /animals', { granja: 2 });
    assert.equal(status, rol === 'superadmin' ? 200 : 403, rol);
  }
});

test('transferir exige alcance en la granja de origen y en la de destino', opts, async () => {
  const hoy = new Date().toISOString().slice(0, 10);
  const body = (destino: number) => ({
    fecha: hoy, id_granja_destino: destino, id_recinto_destino: destino, ids_animales: [1], motivo: 'prueba',
  });
  await pool.query('INSERT INTO usuario_granjas (id_usuario,id_granja) VALUES ($1,2),($2,2)', [idDe('supervisor'), idDe('encargado')]);

  const fuera = await pedir('supervisor', 'POST /cuyes/movements/transfer', { body: body(3) });
  assert.equal(fuera.status, 403, 'destino fuera de su alcance');
  const encargado = await pedir('encargado', 'POST /cuyes/movements/transfer', { body: body(2) });
  assert.equal(encargado.status, 403, 'el encargado no transfiere aunque tenga las dos granjas');
  const dentro = await pedir('supervisor', 'POST /cuyes/movements/transfer', { body: body(2) });
  assert.equal(dentro.status, 201, JSON.stringify(dentro.datos));
  const { rows } = await pool.query('SELECT id_granja FROM animales WHERE id = 1');
  assert.equal(rows[0].id_granja, 2);
});

test('el encargado anula una mortalidad y el animal vuelve a la granja', opts, async () => {
  const hoy = new Date().toISOString().slice(0, 10);
  const alta = await pedir('encargado', 'POST /mortality', { body: { fecha: hoy, id_animales: [1], causa: 'error' } });
  assert.equal(alta.status, 201, JSON.stringify(alta.datos));
  const { rows: [m] } = await pool.query('SELECT id FROM mortalidades');
  const anulada = await pedir('encargado', `POST /audit/void/mortality/${m.id}`, { body: { motivo: 'duplicado' } });
  assert.ok(anulada.status < 300, JSON.stringify(anulada.datos));
  const { rows } = await pool.query('SELECT estado FROM animales WHERE id = 1');
  assert.equal(rows[0].estado, 'activo');
});

test('una cuenta desactivada o con otro rol pierde el acceso aunque su token siga vigente', opts, async () => {
  assert.equal((await pedir('encargado', 'GET /animals')).status, 200);
  await pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [idDe('encargado')]);
  assert.equal((await pedir('encargado', 'GET /animals')).status, 401);

  await pool.query(`UPDATE usuarios SET rol = 'auxiliar' WHERE id = $1`, [idDe('admin')]);
  assert.equal((await pedir('admin', 'GET /users')).status, 401);
  assert.equal((await pedir('admin', 'GET /users', { id: 999 })).status, 401, 'la cuenta ya no existe');
});

test('el admin solo agrega o quita de su granja las cuentas que creó', opts, async () => {
  const { rows: [propia] } = await pool.query(
    `INSERT INTO usuarios (nombre,email,password_hash,rol,created_by) VALUES ('p','p@test','x','auxiliar',$1) RETURNING id`,
    [idDe('admin')],
  );
  const actuales = [2, 3, 4, 5];
  const asignar = (rol: Rol, usuario_ids: number[]) => pedir(rol, 'PUT /farms/1/users', { body: { usuario_ids } });
  const enGranja = async () =>
    (await pool.query('SELECT id_usuario FROM usuario_granjas WHERE id_granja = 1 ORDER BY 1')).rows.map((r) => r.id_usuario);

  assert.equal((await asignar('admin', [2])).status, 403, 'no puede quitar cuentas ajenas');
  assert.equal((await asignar('admin', [...actuales, 1])).status, 403, 'no puede agregar cuentas ajenas');
  assert.equal((await asignar('admin', [...actuales, 999])).status, 400, 'la cuenta no existe');
  assert.deepEqual(await enGranja(), actuales);

  assert.equal((await asignar('admin', [...actuales, propia.id])).status, 200);
  assert.deepEqual(await enGranja(), [...actuales, propia.id]);
  assert.equal((await asignar('superadmin', [2])).status, 200);
  assert.deepEqual(await enGranja(), [2]);
});

test('la auditoría sin granja solo la ve el superadmin y nunca muestra el hash de la contraseña', opts, async () => {
  await pool.query(`
    INSERT INTO audit_log (accion,entidad,id_granja,antes) VALUES
      ('sin-granja','usuario',NULL,'{"email":"x","password_hash":"viejo"}'),
      ('con-granja','usuario',1,'{"email":"x","password_hash":"viejo"}')`);
  const acciones = async (rol: Rol) => {
    const { datos } = await pedir(rol, 'GET /audit');
    assert.ok(!JSON.stringify(datos).includes('password_hash'), rol);
    assert.equal(datos.find((r: any) => r.accion === 'con-granja').antes.email, 'x');
    return datos.map((r: any) => r.accion).sort();
  };
  assert.deepEqual(await acciones('admin'), ['con-granja']);
  assert.deepEqual(await acciones('supervisor'), ['con-granja']);
  assert.deepEqual(await acciones('superadmin'), ['con-granja', 'sin-granja']);

  // Una edición nueva tampoco guarda el hash.
  assert.equal((await pedir('superadmin', `PATCH /users/${idDe('encargado')}`, { body: { nombre: 'Otro' } })).status, 200);
  const { rows } = await pool.query(`SELECT antes FROM audit_log WHERE accion = 'editar'`);
  assert.equal(rows.length, 1);
  assert.ok(!('password_hash' in rows[0].antes));
});

test('el auxiliar no recibe la fase de ventas en el resumen de procesos', opts, async () => {
  await pool.query(`INSERT INTO ventas (id_granja,fecha,cantidad,precio) VALUES (1,CURRENT_DATE,3,75)`);
  for (const rol of ROLES) {
    const { status, datos } = await pedir(rol, 'GET /cuyes/procesos/resumen');
    assert.equal(status, 200, rol);
    assert.ok(datos.fase_crianza && datos.fase_reproduccion, rol);
    if (rol === 'auxiliar') assert.deepEqual(Object.keys(datos).sort(), ['fase_crianza', 'fase_reproduccion', 'mes']);
    else assert.equal(datos.fase_ventas.ingresos_mes, 75, rol);
  }
});

test('el auxiliar ve los traslados del historial, pero no las transferencias entre granjas', opts, async () => {
  // El animal llegó a la granja 1 por transferencia y después se trasladó dentro de ella.
  await pool.query(`
    INSERT INTO recintos (id_granja,codigo) VALUES (1,'J1B');
    INSERT INTO movimientos (tipo,id_animal,id_granja_origen,id_granja_destino,id_recinto_origen,id_recinto_destino,fecha,motivo) VALUES
      ('transfer',1,2,1,2,1,CURRENT_DATE - 2,'viene de G2'),
      ('relocate',1,1,1,1,4,CURRENT_DATE - 1,'cambio');
    UPDATE animales SET id_recinto = 4 WHERE id = 1`);
  const consultas: [string, string, (d: any) => any[]][] = [
    ['GET', '/cuyes/movements', (d) => d],
    ['GET', '/cuyes/movements/animal/1', (d) => d],
    ['GET', '/cuyes/movements/cage/1', (d) => d.historial],
    ['GET', '/animals/search/A1', (d) => d.historial],
  ];
  for (const rol of ROLES) {
    const esperados = rol === 'auxiliar' ? ['relocate'] : ['relocate', 'transfer'];
    for (const [metodo, path, filas] of consultas) {
      const { status, datos } = await pedir(rol, `${metodo} ${path}`);
      assert.equal(status, 200, `${rol} ${path}`);
      assert.deepEqual(filas(datos).map((m) => m.tipo).sort(), esperados, `${rol} ${path}`);
      if (rol === 'auxiliar') assert.ok(!JSON.stringify(datos).includes('viene de G2'), path);
    }
  }
});
