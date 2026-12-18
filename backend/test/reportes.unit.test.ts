import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PATH_METADATA } from '@nestjs/common/constants';
import { ReportsController } from '../src/cuyes/presentation/http/reports.controller';
import { filtrosListaAnimales } from '../src/cuyes/application/reports.service';

const vistas = path.join(__dirname, '../../frontend/src/views');

/** Rutas `cuyes/reports/<x>` que declara el controlador. */
function rutasDelControlador() {
  const base = Reflect.getMetadata(PATH_METADATA, ReportsController);
  const proto = ReportsController.prototype as any;
  return Object.getOwnPropertyNames(proto)
    .map((m) => Reflect.getMetadata(PATH_METADATA, proto[m]))
    .filter((p) => typeof p === 'string')
    .map((p) => `/${base}/${p}`);
}

test('cada exportación que llama el frontend existe en el backend', () => {
  const rutas = rutasDelControlador();
  const llamadas = new Set<string>();
  for (const archivo of fs.readdirSync(vistas)) {
    const texto = fs.readFileSync(path.join(vistas, archivo), 'utf8');
    for (const m of texto.matchAll(/['"`](\/[a-z]*\/?reports\/[a-z-]+)/g)) llamadas.add(m[1]);
  }
  assert.ok(llamadas.size >= 5, 'se esperaban los botones de exportación');
  for (const ruta of llamadas) assert.ok(rutas.includes(ruta), `${ruta} no existe en el backend`);
});

test('el Excel de animales usa los mismos filtros que la lista', () => {
  assert.deepEqual(
    filtrosListaAnimales({
      estado: 'activo',
      sexo: 'H',
      id_area: '2',
      id_recinto: '5',
      id_raza: '1',
      id_categoria: '3',
      q: ' h 1 ',
      sort: 'ubicacion',
    }),
    {
      estado: 'activo',
      sexo: 'H',
      idArea: 2,
      idJaula: 5,
      idRaza: 1,
      idCategoria: 3,
      q: 'H1',
      sort: 'ubicacion',
    },
  );
  // Como GET /animals: sin estado, solo activos; «todos» no filtra.
  assert.equal(filtrosListaAnimales({}).estado, 'activo');
  assert.equal(filtrosListaAnimales({ estado: 'todos' }).estado, null);
  assert.equal(filtrosListaAnimales({ sexo: 'X', id_recinto: 'abc' }).sexo, null);
  assert.equal(filtrosListaAnimales({ id_recinto: 'abc' }).idJaula, null);
});
