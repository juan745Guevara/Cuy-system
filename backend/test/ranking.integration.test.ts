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
    assert.equal(Number(r.data.peso_partos), 20);
  }
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM ranking_config WHERE id_granja = 1');
  assert.equal(rows[0].n, 1);
});

test('crear la configuración cuando otra petición ya la creó no falla', opts, async () => {
  // Es el cruce real: las dos peticiones leyeron «no hay» y la segunda llega a insertar después.
  await pool.query('DELETE FROM ranking_config');
  const primera: any = await repo.insertDefaultConfig(1);
  const segunda: any = await repo.insertDefaultConfig(1);
  assert.equal(segunda.id, primera.id);
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM ranking_config');
  assert.equal(rows[0].n, 1);
});
