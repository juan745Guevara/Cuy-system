/**
 * Issue #45: los ids de la URL llegan como texto. Esta prueba levanta la API completa
 * sobre la base de prueba, toma de Swagger todas las rutas con un parámetro y las
 * llama con un id de texto (debe responder 400) y con un id que no existe (no debe
 * responder 500). Así una ruta nueva sin IdPipe también queda cubierta.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { abrirBase, opts, url } from './support/db';

const ID_INEXISTENTE = '999999';
let app: INestApplication;
let base = '';
let cerrar: () => Promise<void>;
const tokens: string[] = [];
let rutas: Array<{ metodo: string; ruta: string; params: string[] }> = [];
/** Rutas de una granja (piden x-species-id), con o sin parámetro. */
const deGranja: Array<{ metodo: string; ruta: string }> = [];

before(async () => {
  if (!url) return;
  let pool: any;
  ({ pool, cerrar } = await abrirBase());
  const bcrypt = (await import('bcryptjs')).default;
  const hash = await bcrypt.hash('Clave123!', 4);
  await pool.query("INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('s','super@test',$1,'superadmin'),('a','admin@test',$1,'admin')", [hash]);
  await pool.query("INSERT INTO especies (nombre) VALUES ('cuyes'); INSERT INTO granjas (nombre,id_especie) VALUES ('G',1); INSERT INTO usuario_granjas (id_usuario,id_granja) VALUES (2,1);");

  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET ||= 'secreto-de-prueba';
  const { NestFactory } = await import('@nestjs/core');
  const { ValidationPipe } = await import('@nestjs/common');
  const { DocumentBuilder, SwaggerModule } = await import('@nestjs/swagger');
  const { AppModule } = await import('../src/app.module');
  app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('api/v1');
  await app.listen(0);
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1`;

  for (const email of ['admin@test', 'super@test']) {
    const r = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'Clave123!' }),
    });
    tokens.push((await r.json()).token);
  }

  const doc = SwaggerModule.createDocument(app, new DocumentBuilder().build());
  for (const [ruta, metodos] of Object.entries(doc.paths)) {
    const params = [...ruta.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    for (const [metodo, op] of Object.entries(metodos as Record<string, any>)) {
      if ((op.parameters || []).some((p: any) => p.in === 'header' && p.name === 'x-species-id')) {
        deGranja.push({ metodo: metodo.toUpperCase(), ruta });
      }
      if (params.length) rutas.push({ metodo: metodo.toUpperCase(), ruta, params });
    }
  }
});

after(async () => {
  await app?.close();
  await cerrar?.();
});

/** Llama la ruta con el valor dado en cada parámetro; prueba admin y, si no tiene permiso, superadmin. */
async function llamar(r: { metodo: string; ruta: string; params: string[] }, valor: string) {
  // El código del animal es texto: se busca tal cual.
  const path = r.ruta.replace('/api/v1', '').replace(/\{(\w+)\}/g, (_m, p) => (p === 'codigo' ? 'UM01' : valor));
  let res: Response | null = null;
  for (const token of tokens) {
    res = await fetch(base + path, {
      method: r.metodo,
      headers: {
        authorization: `Bearer ${token}`,
        'x-farm-id': '1',
        'x-species-id': '1',
        'content-type': 'application/json',
      },
      body: r.metodo === 'GET' ? undefined : '{}',
    });
    if (res.status !== 403) break;
  }
  return { path, status: res!.status, body: await res!.text() };
}

test('Swagger expone las rutas con parámetro', opts, () => {
  assert.ok(rutas.length >= 25, `solo ${rutas.length} rutas con parámetro`);
});

test('un id de texto responde 400 «id inválido» en todas las rutas', opts, async () => {
  const fallos: string[] = [];
  for (const r of rutas) {
    if (r.params.every((p) => p === 'codigo')) continue;
    const { path, status, body } = await llamar(r, 'abc');
    if (status !== 400 || !body.includes('id inválido')) fallos.push(`${r.metodo} ${path} → ${status} ${body.slice(0, 80)}`);
  }
  assert.deepEqual(fallos, []);
});

test('un id que no existe nunca responde 500', opts, async () => {
  const fallos: string[] = [];
  for (const r of rutas) {
    const { path, status, body } = await llamar(r, ID_INEXISTENTE);
    if (status >= 500) fallos.push(`${r.metodo} ${path} → ${status} ${body.slice(0, 80)}`);
  }
  assert.deepEqual(fallos, []);
});

test('sin sesión, toda ruta de granja responde 401 aunque falte la especie', opts, async () => {
  assert.ok(deGranja.length >= 50, `solo ${deGranja.length} rutas de granja`);
  const fallos: string[] = [];
  for (const r of deGranja) {
    const path = r.ruta.replace('/api/v1', '').replace(/\{(\w+)\}/g, '1');
    const res = await fetch(base + path, { method: r.metodo, headers: { 'content-type': 'application/json' }, body: r.metodo === 'GET' ? undefined : '{}' });
    const body = await res.text();
    if (res.status !== 401 || !body.includes('Inicie sesión')) fallos.push(`${r.metodo} ${path} → ${res.status} ${body.slice(0, 80)}`);
  }
  assert.deepEqual(fallos, []);
});
