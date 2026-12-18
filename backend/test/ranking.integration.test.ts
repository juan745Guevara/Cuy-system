import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { RankingService } from '../src/cuyes/application/ranking.service';
import { RankingRepository } from '../src/cuyes/infrastructure/persistence/ranking.repository';

let pool: Pool;
let svc: RankingService;
let repo: RankingRepository;
let cerrar: () => Promise<void>;

before(async () => {
  if (!url) return;
  let deps: any;
  ({ pool, deps, cerrar } = await abrirBase());
  repo = new RankingRepository(deps);
  svc = new RankingService(repo, deps);
  await pool.query(`
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);`);
});

after(async () => {
  await cerrar?.();
});

test('la primera visita a Ranking crea la configuración aunque se pida dos veces a la vez', opts, async () => {
  // La pantalla pide /cuyes/ranking y /cuyes/ranking/config juntos; ambos leen la configuración.
  const respuestas: any[] = await Promise.all([1, 2, 3, 4].map(() => svc.getConfig(1)));
  for (const r of respuestas) {
    assert.equal(r.ok, true, r.error);
    assert.equal(Number(r.data.ponderacion_partos), 20);
  }
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM config_ranking WHERE id_granja = 1');
  assert.equal(rows[0].n, 1);
});

test('crear la configuración cuando otra petición ya la creó no falla', opts, async () => {
  // Es el cruce real: las dos peticiones leyeron «no hay» y la segunda llega a insertar después.
  await pool.query('DELETE FROM config_ranking');
  const primera: any = await repo.insertDefaultConfig(1);
  const segunda: any = await repo.insertDefaultConfig(1);
  assert.equal(segunda.id, primera.id);
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM config_ranking');
  assert.equal(rows[0].n, 1);
});

test('los promedios de peso del ranking salen de los pesos de las crías (#67)', opts, async () => {
  await pool.query(`
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo) VALUES (1,'H1','H1','H');
    INSERT INTO partos (id_granja,id_hembra,fecha,vivos_m,vivos_h) VALUES (1,1,'2026-01-10',2,1),(1,1,'2026-04-10',2,0);
    INSERT INTO parto_pesos VALUES (1,'M',1,120),(1,'M',2,110),(1,'H',1,100),(2,'M',1,130),(2,'M',2,130);
    INSERT INTO destetes (id_parto,fecha,destetados_m,destetados_h) VALUES (1,'2026-01-25',2,1),(2,'2026-04-25',2,0);
    INSERT INTO destete_pesos VALUES (1,'M',1,240),(1,'M',2,260),(1,'H',1,220),(2,'X',1,300);`);
  const [h] = await repo.findFemaleRanking(1, null, null);
  assert.deepEqual([Number(h.partos), Number(h.peso_nac_promedio), Number(h.peso_dest_promedio)], [2, 120, 270]);
});
