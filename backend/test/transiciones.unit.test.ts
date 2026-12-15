/**
 * Cambio de categoría por edad (CUY-02): reglas de edad y propuestas
 * con los plazos configurados en la granja.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CatalogsService } from '../src/cuyes/application/catalogs.service';
import { diasEntre, tipoCategoria } from '../src/cuyes/application/edades';

const hace = (dias: number) => new Date(Date.now() - dias * 86400000).toISOString().slice(0, 10);
const categorias = [
  { id: 1, nombre: 'gazapo' },
  { id: 2, nombre: 'recria' },
  { id: 3, nombre: 'reproductora' },
  { id: 4, nombre: 'reproductor' },
  { id: 5, nombre: 'descarte' },
];
const auditados: any[] = [];
const deps: any = { toDeps: () => ({ audit: { write: async (e: any) => auditados.push(e) } }) };

function servicio(animales: any[], config: Array<{ tipo: string; dias: number }>) {
  const cambios: any[] = [];
  const repo: any = {
    getAlertConfig: async () => config,
    getFarmSpecies: async () => 1,
    listCategories: async () => categorias,
    getAnimalsWithCategory: async () => animales,
    updateAnimalCategories: async (_f: number, c: any[]) => cambios.push(...c),
  };
  return { svc: new CatalogsService(repo, deps), cambios };
}

test('tipo de categoría: «recría» no es «cría» y «reproductora» no es «reproductor»', () => {
  assert.deepEqual(
    ['gazapo', 'Cría', 'recria', 'Recría', 'reproductora', 'reproductor', 'descarte'].map(tipoCategoria),
    ['gazapo', 'gazapo', 'recria', 'recria', 'reproductora', 'reproductor', 'otra'],
  );
  assert.equal(diasEntre('2026-02-01', '2026-06-01'), 120);
  assert.equal(diasEntre('2026-03-29', '2026-03-30'), 1);
});

test('propone el cambio según los plazos configurados (recría 30 días, empadre 120)', async () => {
  const animales = [
    { id: 1, codigo: 'UM01', sexo: 'M', categoria: 'gazapo', fecha_nacimiento: hace(29) },
    { id: 2, codigo: 'UM02', sexo: 'M', categoria: 'gazapo', fecha_nacimiento: hace(30) },
    { id: 3, codigo: 'UH01', sexo: 'H', categoria: 'recria', fecha_nacimiento: hace(119) },
    { id: 4, codigo: 'UH02', sexo: 'H', categoria: 'recria', fecha_nacimiento: hace(120) },
    { id: 5, codigo: 'UM03', sexo: 'M', categoria: 'recria', fecha_nacimiento: hace(150) },
    { id: 6, codigo: 'UH03', sexo: 'H', categoria: 'reproductora', fecha_nacimiento: hace(400) },
  ];
  const { svc } = servicio(animales, [{ tipo: 'edad_recria', dias: 30 }, { tipo: 'edad_empadre', dias: 120 }]);
  const r: any = await svc.getTransitions(1);
  assert.deepEqual(r.data.plazos, { edad_recria: 30, edad_empadre: 120 });
  assert.deepEqual(
    r.data.propuestas.map((p: any) => [p.codigo, p.categoria_actual, p.categoria_propuesta]),
    [['UM03', 'recria', 'reproductor'], ['UH02', 'recria', 'reproductora'], ['UM02', 'gazapo', 'recria']],
  );
});

test('confirmar aplica solo las propuestas vigentes y deja constancia', async () => {
  const animales = [
    { id: 1, codigo: 'UM01', sexo: 'M', categoria: 'gazapo', fecha_nacimiento: hace(40) },
    { id: 2, codigo: 'UH01', sexo: 'H', categoria: 'recria', fecha_nacimiento: hace(95) },
    { id: 3, codigo: 'UH02', sexo: 'H', categoria: 'recria', fecha_nacimiento: hace(60) },
  ];
  const { svc, cambios } = servicio(animales, []);
  const r: any = await svc.applyTransitions({ farmId: 1, userId: 1, body: { ids_animales: [1, 2, 3] } });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(cambios, [{ id: 1, id_categoria: 2 }, { id: 2, id_categoria: 3 }]);
  assert.deepEqual(r.data.omitidos, [3]);
  assert.match(auditados.at(-1).detalle, /2 animal/);

  const nada: any = await svc.applyTransitions({ farmId: 1, userId: 1, body: { ids_animales: [3] } });
  assert.equal(nada.status, 409);
  const vacio: any = await svc.applyTransitions({ farmId: 1, userId: 1, body: { ids_animales: [] } });
  assert.equal(vacio.status, 400);
});
