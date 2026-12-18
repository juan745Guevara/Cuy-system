import { MortalityRepositoryPort } from '../../domain/ports/mortality.repository.port';
import { Injectable } from '@nestjs/common';
import { SharedDepsService } from '../../../shared/deps/shared-deps.service';
import {
  commonValue,
  dischargeAnimals,
  lockAnimals,
} from '../../../shared/animals/animal-discharge';

@Injectable()
export class MortalityRepository extends MortalityRepositoryPort {
  constructor(private readonly sharedDeps: SharedDepsService) { super(); }

  private get db() {
    return this.sharedDeps.db;
  }

  async create(params: {
    farmId: number;
    userId: number;
    data: Record<string, unknown>;
  }) {
    const { farmId, userId, data } = params;
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      // CU-07 (FA-7.1): solo muere un animal que sigue en la población (activo o marcado
      // para descarte); si alguno ya salió, no se guarda nada.
      const ids = data.ids as number[];
      const { animales, noDisponibles } = await lockAnimals(client, farmId, ids, [
        'activo',
        'descarte',
      ]);
      if (noDisponibles.length) {
        await client.query('ROLLBACK');
        return { error: 'ANIMAL_NO_DISPONIBLE', no_disponibles: noDisponibles };
      }
      const { rows } = await client.query(
        `INSERT INTO mortalidades
          (id_granja, id_animal, fecha, clasificacion, categoria, cantidad, causa, id_recinto, created_by)
         VALUES ($1,$2,$3::date,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [
          farmId,
          ids.length === 1 ? ids[0] : null,
          data.fecha,
          commonValue(animales, 'raza'),
          commonValue(animales, 'categoria'),
          ids.length,
          data.causa || null,
          data.id_recinto || commonValue(animales, 'id_recinto'),
          userId,
        ],
      );
      await dischargeAnimals(client, 'mortalidad', rows[0].id, ids, {
        fecha: data.fecha,
        motivo: data.causa || 'Mortalidad',
      });
      await client.query('COMMIT');
      return { registro: rows[0] };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async list(farmId: number) {
    const { rows } = await this.db.query(
      `SELECT m.*,
              (SELECT COALESCE(json_agg(a.codigo ORDER BY a.codigo), '[]')
                 FROM mortalidad_animales ma JOIN animales a ON a.id = ma.id_animal
                WHERE ma.id_mortalidad = m.id) AS animales
         FROM mortalidades m
        WHERE m.id_granja = $1
        ORDER BY m.fecha DESC, m.id DESC`,
      [farmId],
    );
    return rows;
  }
}
