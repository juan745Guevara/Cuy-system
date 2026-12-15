import { WeaningsRepositoryPort } from '../../domain/ports/weanings.repository.port';
import { Injectable } from '@nestjs/common';
import { CuyesDepsService } from '../../application/cuyes-deps.service';
import { PupDestination, WeaningMove } from '../../domain/weaning-pups';
import {
  commonValue,
  dischargeAnimals,
  lockAnimals,
} from '../../../shared/animals/animal-discharge';
import { promedioPesos } from '../../../shared/utils/helpers';
import { findCage, relocateAnimal } from './cage-moves';


@Injectable()
export class WeaningsRepository extends WeaningsRepositoryPort {
  constructor(private readonly cuyesDeps: CuyesDepsService) { super(); }

  private get db() {
    return this.cuyesDeps.toDeps().db;
  }

  /** Categoría a la que pasan las crías destetadas: recría o, si no existe, reemplazo. */
  async weaningCategory(farmId: number, client: any = this.db) {
    const { rows } = await client.query(
      `SELECT c.id, c.nombre, c.proposito_area FROM categorias c
       JOIN granjas g ON g.id_especie = c.id_especie
       WHERE g.id = $1 AND LOWER(c.nombre) IN ('recria', 'reemplazo') AND c.activa = true
       ORDER BY LOWER(c.nombre) = 'recria' DESC LIMIT 1`,
      [farmId],
    );
    return (rows[0] || null) as { id: number; nombre: string; proposito_area: string | null } | null;
  }

  findCage(farmId: number, idJaula: number) {
    return findCage(this.db, idJaula, farmId);
  }

  async findBirth(farmId: number, partoId: number) {
    const { rows } = await this.db.query(
      `SELECT * FROM partos WHERE id = $1 AND id_granja = $2`,
      [partoId, farmId],
    );
    return rows[0] || null;
  }

  async listActivePups(farmId: number, partoId: number, client: any = this.db) {
    const { rows } = await client.query(
      `SELECT id, codigo, sexo, id_jaula FROM animales
       WHERE id_parto_origen = $1 AND id_granja = $2 AND estado = 'activo'
       ORDER BY sexo DESC, id`,
      [partoId, farmId],
    );
    return rows as { id: number; codigo: string; sexo: string; id_jaula: number | null }[];
  }

  async createWeaning(params: {
    farmId: number;
    userId: number;
    parto: any;
    data: {
      fecha_destete: unknown;
      destinos: PupDestination[];
      traslados: WeaningMove[];
      id_jaula_m?: unknown;
      id_jaula_h?: unknown;
    };
  }) {
    const { farmId, userId, parto, data } = params;
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      // Un parto se desteta una sola vez: se bloquea el parto para que dos envíos
      // simultáneos no pasen a la vez esta comprobación.
      await client.query(`SELECT id FROM partos WHERE id = $1 FOR UPDATE`, [parto.id]);
      const { rows: previos } = await client.query(
        `SELECT id, fecha_destete::text AS fecha_destete FROM destetes WHERE id_parto = $1 LIMIT 1`,
        [parto.id],
      );
      if (previos.length) {
        await client.query('ROLLBACK');
        return { error: 'DESTETE_DUPLICADO', destete_previo: previos[0] };
      }

      // CU-04: cada cría activa del parto lleva un destino, sin faltar ni sobrar ninguna.
      const ids = data.destinos.map((d) => d.id_animal);
      const { animales } = await lockAnimals(client, farmId, ids, ['activo']);
      const crias = await this.listActivePups(farmId, parto.id, client);
      const deEsteParto = new Set(crias.map((c) => Number(c.id)));
      const ajenas = ids.filter((id) => !deEsteParto.has(id));
      const sinDestino = crias.filter((c) => !ids.includes(Number(c.id)));
      if (ajenas.length || sinDestino.length) {
        await client.query('ROLLBACK');
        return {
          error: 'CRIAS_NO_COINCIDEN',
          no_disponibles: ajenas,
          sin_destino: sinDestino.map((c) => c.codigo),
        };
      }

      const destinoDe = new Map(data.destinos.map((d) => [d.id_animal, d]));
      const destetadas = crias
        .map((c) => ({ ...c, id: Number(c.id), ...destinoDe.get(Number(c.id))! }))
        .filter((c) => c.destino === 'destetado');
      const muertas = animales.filter((a) => destinoDe.get(Number(a.id))!.destino === 'muerto');
      const machos = destetadas.filter((c) => c.sexo === 'M');
      const hembras = destetadas.filter((c) => c.sexo !== 'M');
      // El registro oficial solo tiene tres columnas de peso por sexo; el promedio cuenta a todas.
      const pesos = (grupo: typeof destetadas) => {
        const conPeso = grupo.filter((c) => c.peso !== null).map((c) => c.peso);
        return [0, 1, 2].map((i) => conPeso[i] ?? null);
      };

      const { rows } = await client.query(
        `INSERT INTO destetes
          (id_parto, fecha_destete, destetados_m, destetados_h, muertos,
           peso_promedio, id_jaula_m, id_jaula_h,
           peso_m1, peso_m2, peso_m3, peso_h1, peso_h2, peso_h3, created_by)
         VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
        [
          parto.id,
          data.fecha_destete,
          machos.length,
          hembras.length,
          muertas.length,
          promedioPesos(...destetadas.map((c) => c.peso)),
          data.id_jaula_m || null,
          data.id_jaula_h || null,
          ...pesos(machos),
          ...pesos(hembras),
          userId,
        ],
      );

      const idRecria = (await this.weaningCategory(farmId, client))?.id ?? null;
      const trasladoDe = new Map(data.traslados.map((t) => [t.id_animal, t]));
      for (const c of destetadas) {
        await client.query(
          `UPDATE animales SET id_categoria = COALESCE($1, id_categoria), updated_at = NOW()
           WHERE id = $2`,
          [idRecria, c.id],
        );
        // CUY-09: el paso a la jaula de recría queda en el historial como un traslado.
        const t = trasladoDe.get(c.id);
        if (t && t.id_jaula_destino !== c.id_jaula) {
          await relocateAnimal(client, {
            farmId,
            userId,
            idAnimal: c.id,
            idJaulaOrigen: c.id_jaula,
            idJaulaDestino: t.id_jaula_destino,
            fecha: data.fecha_destete,
            motivo: 'Destete',
            excedio: t.excedio,
            avisoArea: t.aviso_area,
          });
        }
        if (c.peso !== null) {
          await client.query(
            `INSERT INTO pesajes (id_granja, id_animal, fecha, peso_gramos, fuera_rango, created_by)
             VALUES ($1,$2,$3::date,$4,false,$5)`,
            [farmId, c.id, data.fecha_destete, c.peso, userId],
          );
        }
      }

      if (muertas.length) {
        const { rows: mortalidad } = await client.query(
          `INSERT INTO mortalidad
            (id_granja, id_animal, fecha, clasificacion, categoria, cantidad, causa, id_jaula, created_by)
           VALUES ($1,$2,$3::date,$4,$5,$6,'Muertos al destete',$7,$8) RETURNING id`,
          [
            farmId,
            muertas.length === 1 ? muertas[0].id : null,
            data.fecha_destete,
            commonValue(muertas, 'raza'),
            commonValue(muertas, 'categoria'),
            muertas.length,
            commonValue(muertas, 'id_jaula'),
            userId,
          ],
        );
        await dischargeAnimals(
          client,
          'mortalidad',
          mortalidad[0].id,
          muertas.map((a) => Number(a.id)),
          { fecha: data.fecha_destete, motivo: 'Muerto al destete' },
        );
      }

      await client.query(
        `INSERT INTO animal_particularidades (id_animal, texto, created_by)
         VALUES ($1, $2, $3)`,
        [
          parto.id_hembra,
          `Weaning ${data.fecha_destete}: ${machos.length}M + ${hembras.length}H (pups → rearing)`,
          userId,
        ],
      );

      await client.query('COMMIT');
      return { destete: rows[0] };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listWeanings(farmId: number) {
    const { rows } = await this.db.query(
      `SELECT d.*, p.fecha_parto, a.codigo AS hembra_codigo
       FROM destetes d
       JOIN partos p ON p.id = d.id_parto
       JOIN animales a ON a.id = p.id_hembra
       WHERE p.id_granja = $1
       ORDER BY d.fecha_destete DESC`,
      [farmId],
    );
    return rows;
  }
}
