/**
 * Correcciones de seguridad que complementan la matriz de permisos (issue #69). Levantan la API
 * completa sobre la base de prueba, con los mismos guards que en producción:
 * 1. la auditoría no guarda ni devuelve el hash de la contraseña, y sin granja solo la ve el superadmin;
 * 2. una cuenta desactivada o con otro rol pierde el acceso en la siguiente petición;
 * 3. un admin solo agrega o quita de su granja las cuentas que creó;
 * 4. sin `ventas_consultar` no se reciben ventas ni transferencias en las consultas comunes.
 */
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { AUDIT_SERVICE } from '../src/platform/platform.tokens';
import { PERMISOS, ROLES, type Rol } from '../src/shared/auth/permisos';

let app: INestApplication;
let base = '';
let pool: Pool;
let cerrar: () => Promise<void>;
let hash = '';

/** Cuentas 1 a 5, en el orden de ROLES. */
const idDe = (rol: Rol) => ROLES.indexOf(rol) + 1;

async function pedir(rol: Rol, ruta: string, body?: unknown, id = idDe(rol)) {
  const [method, path] = ruta.split(' ');
  const token = jwt.sign({ id, rol, email: `${rol}@test`, nombre: rol }, process.env.JWT_SECRET as string);
  const res = await fetch(base + path, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'x-farm-id': '1',
      'x-species-id': '1',
    },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
  });
  const datos: any = await res.json().catch(() => null);
  return { status: res.status, datos };
}

before(async () => {
  if (!url) return;
  ({ pool, cerrar } = await abrirBase());
  hash = await bcrypt.hash('Clave123!', 4);
  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET ||= 'secreto-de-prueba';
  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../src/app.module');
  app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api/v1');
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1`;
});

after(async () => {
  await app?.close();
  await cerrar?.();
});

beforeEach(async () => {
  if (!url) return;
  await pool.query('TRUNCATE usuarios, especies, granjas, audit_log RESTART IDENTITY CASCADE');
  for (const rol of ROLES) {
    await pool.query('INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ($1,$2,$3,$1)', [rol, `${rol}@test`, hash]);
  }
  await pool.query(`
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G1',1),('G2',1);
    INSERT INTO usuario_granjas (id_usuario,id_granja) SELECT id,1 FROM usuarios WHERE rol <> 'superadmin';
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'recria');
    INSERT INTO recintos (id_granja,codigo) VALUES (1,'J1'),(2,'J2'),(1,'J1B');
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_categoria,id_recinto) VALUES (1,'A1','A1','H',1,3);
  `);
});

async function cuentaCreadaPor(creador: number, email: string, activo = true): Promise<number> {
  const { rows } = await pool.query(
    `INSERT INTO usuarios (nombre,email,password_hash,rol,created_by,activo) VALUES ('p',$1,$2,'auxiliar',$3,$4) RETURNING id`,
    [email, hash, creador, activo],
  );
  return rows[0].id;
}

test('editar o reactivar una cuenta no guarda el hash en la auditoría', opts, async () => {
  const id = idDe('encargado');
  const editar = (body: unknown) => pedir('superadmin', `PATCH /users/${id}`, body);
  assert.equal((await editar({ nombre: 'Otro', password: 'Nueva123!' })).status, 200);
  assert.equal((await editar({ activo: false })).status, 200);
  assert.equal((await editar({ activo: true })).status, 200);

  // Volver a crear una cuenta inactiva la reactiva por otro camino.
  await cuentaCreadaPor(idDe('admin'), 'inactiva@test', false);
  const alta = await pedir('admin', 'POST /users', {
    nombre: 'p', email: 'inactiva@test', password: 'Nueva123!', rol: 'auxiliar', granja_ids: [1],
  });
  assert.equal(alta.datos.reactivada, true, JSON.stringify(alta.datos));

  const { rows } = await pool.query(
    `SELECT accion, antes, antes::text || COALESCE(despues::text, '') AS texto FROM audit_log WHERE entidad = 'usuario' ORDER BY id`,
  );
  assert.deepEqual(rows.map((r) => r.accion), ['editar', 'eliminar', 'reactivar', 'reactivar']);
  assert.equal(rows[0].antes.email, 'encargado@test', 'conserva el resto de la cuenta');
  for (const r of rows) assert.ok(!r.texto.includes('password_hash') && !r.texto.includes('$2'), r.accion);
});

test('GET /audit oculta el hash de los registros antiguos y conserva lo demás', opts, async () => {
  await pool.query(`
    INSERT INTO audit_log (accion,entidad,id_granja,antes,despues) VALUES
      ('editar','usuario',1,'{"email":"x","password_hash":"viejo"}','{"email":"y","password_hash":"nuevo"}'),
      ('crear','movimiento',1,NULL,'[{"id":7}]')`);
  const { status, datos } = await pedir('admin', 'GET /audit');
  assert.equal(status, 200);
  const de = (accion: string) => datos.find((r: any) => r.accion === accion);
  assert.deepEqual([de('editar').antes, de('editar').despues], [{ email: 'x' }, { email: 'y' }]);
  assert.deepEqual([de('crear').antes, de('crear').despues], [null, [{ id: 7 }]]);
});

test('los registros de auditoría sin granja son solo del superadmin', opts, async () => {
  await pool.query(`
    INSERT INTO audit_log (accion,entidad,id_granja) VALUES
      ('sin-granja','usuario',NULL),('granja-1','usuario',1),('granja-2','usuario',2)`);
  const acciones = (filas: any[]) => filas.map((r) => r.accion).sort();
  for (const ruta of ['GET /audit', 'GET /audit?entidad=usuario']) {
    const { status, datos } = await pedir('admin', ruta);
    assert.equal(status, 200);
    assert.deepEqual(acciones(datos), ['granja-1'], ruta);
  }

  // La matriz de permisos no le abre /audit al superadmin: su caso se comprueba en el servicio.
  assert.equal((await pedir('superadmin', 'GET /audit')).status, 403);
  const servicio: any = app.get(AUDIT_SERVICE, { strict: false });
  assert.deepEqual(acciones((await servicio.list(1, {}, 'superadmin')).data), ['granja-1', 'sin-granja']);
  assert.deepEqual(acciones((await servicio.list(1, {})).data), ['granja-1'], 'sin rol, lo más restrictivo');
});

test('una cuenta desactivada pierde el acceso en la siguiente petición', opts, async () => {
  assert.equal((await pedir('encargado', 'GET /animals')).status, 200);
  await pedir('superadmin', `PATCH /users/${idDe('encargado')}`, { activo: false });
  assert.equal((await pedir('encargado', 'GET /animals')).status, 401);
  assert.equal((await pedir('encargado', 'GET /auth/me')).status, 401);
});

test('una cuenta con otro rol, o que ya no existe, no puede usar su token anterior', opts, async () => {
  assert.equal((await pedir('admin', 'GET /users')).status, 200);
  await pool.query(`UPDATE usuarios SET rol = 'auxiliar' WHERE id = $1`, [idDe('admin')]);
  assert.equal((await pedir('admin', 'GET /users')).status, 401);
  assert.equal((await pedir('auxiliar', 'GET /animals', undefined, idDe('admin'))).status, 200, 'con un token del rol nuevo sí entra');
  assert.equal((await pedir('admin', 'GET /users', undefined, 999)).status, 401);
});

test('el admin solo agrega o quita de su granja las cuentas que creó', opts, async () => {
  const propia = await cuentaCreadaPor(idDe('admin'), 'propia@test');
  const ajena = await cuentaCreadaPor(idDe('superadmin'), 'ajena@test');
  const actuales = [2, 3, 4, 5];
  const asignar = async (rol: Rol, usuario_ids: number[], granja = 1) =>
    (await pedir(rol, `PUT /farms/${granja}/users`, { usuario_ids })).status;
  const enGranja = async () =>
    (await pool.query('SELECT id_usuario FROM usuario_granjas WHERE id_granja = 1 ORDER BY 1')).rows.map((r) => r.id_usuario);

  assert.equal(await asignar('admin', [2]), 403, 'quitar cuentas ajenas');
  assert.equal(await asignar('admin', [...actuales, ajena]), 403, 'agregar una cuenta ajena');
  assert.equal(await asignar('admin', [...actuales, 999]), 400, 'cuenta inexistente');
  assert.equal(await asignar('admin', [propia], 2), 403, 'granja fuera de su alcance');
  assert.deepEqual(await enGranja(), actuales, 'los rechazos no cambian nada');

  assert.equal(await asignar('admin', [...actuales, propia]), 200);
  assert.deepEqual(await enGranja(), [...actuales, propia]);
  assert.equal(await asignar('admin', actuales), 200, 'quitar la propia');
  assert.deepEqual(await enGranja(), actuales);
  assert.equal(await asignar('superadmin', [2, ajena]), 200, 'el superadmin no tiene ese límite');
  assert.deepEqual(await enGranja(), [2, ajena]);
});

test('sin acceso a ventas, el resumen de procesos no trae la fase de ventas', opts, async () => {
  await pool.query('INSERT INTO ventas (id_granja,fecha,cantidad,precio) VALUES (1,CURRENT_DATE,3,75)');
  for (const rol of PERMISOS.consultar) {
    const { status, datos } = await pedir(rol, 'GET /cuyes/procesos/resumen');
    assert.equal(status, 200, rol);
    const fases = ['fase_crianza', 'fase_reproduccion', ...(rol === 'auxiliar' ? [] : ['fase_ventas'])];
    assert.deepEqual(Object.keys(datos).sort(), [...fases, 'mes'], rol);
  }
});

test('sin acceso a ventas, los historiales muestran traslados pero no transferencias', opts, async () => {
  // El animal llegó a la granja 1 por transferencia y después se trasladó dentro de ella.
  await pool.query(`
    INSERT INTO movimientos (tipo,id_animal,id_granja_origen,id_granja_destino,id_recinto_origen,id_recinto_destino,fecha,motivo) VALUES
      ('transfer',1,2,1,2,1,CURRENT_DATE - 2,'viene de G2'),
      ('relocate',1,1,1,1,3,CURRENT_DATE - 1,'cambio')`);
  const consultas: [string, (d: any) => any[]][] = [
    ['/cuyes/movements', (d) => d],
    ['/cuyes/movements/animal/1', (d) => d],
    ['/cuyes/movements/cage/1', (d) => d.historial],
    ['/animals/search/A1', (d) => d.historial],
  ];
  for (const rol of PERMISOS.consultar) {
    const esperados = rol === 'auxiliar' ? ['relocate'] : ['relocate', 'transfer'];
    for (const [path, filas] of consultas) {
      const { status, datos } = await pedir(rol, `GET ${path}`);
      assert.equal(status, 200, `${rol} ${path}`);
      assert.deepEqual(filas(datos).map((m) => m.tipo).sort(), esperados, `${rol} ${path}`);
      if (rol === 'auxiliar') assert.ok(!JSON.stringify(datos).includes('viene de G2'), path);
    }
  }
});
