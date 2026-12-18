import { BreedingsRepositoryPort } from '../../domain/ports/breedings.repository.port';
import { Injectable } from '@nestjs/common';
import { CuyesDepsService } from '../../application/cuyes-deps.service';
import { siguienteCodigo } from '../../../shared/database/codigo-animal';
import { dischargeAnimals, lockAnimals } from '../../../shared/animals/animal-discharge';
import { pesosSql } from '../../../shared/database/pesos.sql';

/** Hembras del empadre y, entre ellas, las que quedaron preñadas: se cuentan, no se guardan. */
const conteosEmpadreSql = `
                (SELECT COUNT(*)::int FROM empadre_hembras eh WHERE eh.id_empadre = e.id) AS cantidad_hembras,
                (SELECT COUNT(*)::int FROM empadre_hembras eh
                  WHERE eh.id_empadre = e.id AND eh.resultado = 'prenez') AS cantidad_prenadas`;

@Injectable()
export class BreedingsRepository extends BreedingsRepositoryPort {
  constructor(private readonly cuyesDeps: CuyesDepsService) { super(); }

  private get db() {
    return this.cuyesDeps.toDeps().db;
  }

  async findAnimal(farmId, id, sexo) {
      const { rows } = await this.db.query(
        `SELECT * FROM animales WHERE id = $1 AND id_granja = $2 AND estado = 'activo'`,
        [id, farmId]
      );
      return rows[0] || null;
    }
  async findFemaleAnyState(farmId, id) {
      const { rows } = await this.db.query(
        `SELECT * FROM animales WHERE id=$1 AND id_granja=$2 AND sexo='H'`,
        [id, farmId]
      );
      return rows[0] || null;
    }
  async findMale(farmId, id) {
      const { rows } = await this.db.query(
        `SELECT * FROM animales WHERE id = $1 AND id_granja = $2 AND sexo = 'M'`,
        [id, farmId]
      );
      return rows[0] || null;
    }
  async getLastBirthDate(hembraId) {
      const { rows } = await this.db.query(
        `SELECT fecha FROM partos WHERE id_hembra=$1 ORDER BY fecha DESC LIMIT 1`,
        [hembraId]
      );
      return rows[0]?.fecha || null;
    }
  /** Días configurados para un plazo de la granja (config_alertas), o null. */
  async getConfigDays(farmId, tipo) {
    const { rows } = await this.db.query(
      `SELECT dias FROM config_alertas WHERE id_granja = $1 AND tipo = $2`,
      [farmId, tipo],
    );
    return rows[0]?.dias ?? null;
  }

  /** Categorías activas de la especie de la granja. */
  async listFarmCategories(farmId) {
    const { rows } = await this.db.query(
      `SELECT c.id, c.nombre FROM categorias c
       JOIN granjas g ON g.id_especie = c.id_especie
       WHERE g.id = $1 AND c.activo = true
       ORDER BY c.id`,
      [farmId],
    );
    return rows;
  }

  async findByCode(farmId, codigoNorm) {
      const { rows } = await this.db.query(
        'SELECT id, codigo, sexo, estado FROM animales WHERE id_granja = $1 AND codigo_norm = $2',
        [farmId, codigoNorm]
      );
      return rows[0] || null;
    }
  /** Alta de reproductora o reproductor. Sin código, reserva el siguiente UM/UH en la misma transacción. */
  async insertBreedingMale(data) {
      if (!data.codigo) {
        const client = await this.db.connect();
        try {
          await client.query('BEGIN');
          const codigo = await siguienteCodigo(client, data.farmId, data.sexo);
          const animal = await this.insertarAnimal(client, { ...data, codigo, codigoNorm: codigo });
          await client.query('COMMIT');
          return animal;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      }
      return this.insertarAnimal(this.db, data);
    }
  private async insertarAnimal(db, data) {
      const { rows } = await db.query(
        `INSERT INTO animales
          (id_granja, codigo, codigo_norm, sexo, id_raza, id_categoria, id_recinto, fecha_nacimiento, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::date,$9) RETURNING *`,
        [
          data.farmId,
          data.codigo,
          data.codigoNorm,
          data.sexo,
          data.id_raza || null,
          data.id_categoria || null,
          data.id_recinto || null,
          data.fecha_nacimiento || null,
          data.userId,
        ]
      );
      return rows[0];
    }
  async insertNote(idAnimal, texto, userId) {
      await this.db.query(
        `INSERT INTO animal_particularidades (id_animal, texto, created_by) VALUES ($1,$2,$3)`,
        [idAnimal, texto, userId]
      );
    }
  async createBreeding({ farmId, userId, id_macho, id_recinto, fecha, peso_antes, peso_despues, fecha_peso_despues = null, hembras, notas }) {
      const client = await this.db.connect();
      try {
        await client.query('BEGIN');
        // Los pesos del macho son pesajes de su historial (CUY-13, CUY-16); el empadre guarda cuáles.
        const idPesajeAntes = peso_antes
          ? await this.pesajeMacho(client, farmId, id_macho, fecha, peso_antes, userId)
          : null;
        const idPesajeDespues = peso_despues
          ? await this.pesajeMacho(client, farmId, id_macho, fecha_peso_despues || fecha, peso_despues, userId)
          : null;
        const { rows } = await client.query(
          `INSERT INTO empadres
            (id_granja, id_macho, id_recinto, fecha, id_pesaje_antes, id_pesaje_despues, notas, created_by)
           VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8) RETURNING *`,
          [
            farmId,
            id_macho || null,
            id_recinto || null,
            fecha,
            idPesajeAntes,
            idPesajeDespues,
            notas || null,
            userId,
          ]
        );
        const emp = rows[0];
        for (const hid of hembras) {
          await client.query(
            `INSERT INTO empadre_hembras (id_empadre, id_hembra) VALUES ($1,$2)`,
            [emp.id, hid]
          );
        }
        if (id_macho) {
          const catRepro = await client.query(
            `SELECT c.id FROM categorias c
             JOIN granjas g ON g.id_especie = c.id_especie
             WHERE g.id = $1 AND LOWER(c.nombre) = 'reproductor' AND c.activo = true LIMIT 1`,
            [farmId]
          );
          if (catRepro.rows[0]) {
            await client.query(
              `UPDATE animales SET id_categoria = $1, updated_at = NOW()
               WHERE id = $2 AND id_granja = $3`,
              [catRepro.rows[0].id, id_macho, farmId]
            );
          }
        }
        await client.query('COMMIT');
        return emp;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }
  async listBreedings(farmId) {
      const { rows } = await this.db.query(
        `SELECT e.*, m.codigo AS macho_codigo,${conteosEmpadreSql},
                pa.peso_gramos AS peso_antes, pd.peso_gramos AS peso_despues,
                COALESCE((SELECT array_agg(eh.id_hembra ORDER BY eh.id_hembra)
                          FROM empadre_hembras eh WHERE eh.id_empadre = e.id), '{}') AS ids_hembras
         FROM empadres e
         LEFT JOIN animales m ON m.id = e.id_macho
         LEFT JOIN pesajes pa ON pa.id = e.id_pesaje_antes
         LEFT JOIN pesajes pd ON pd.id = e.id_pesaje_despues
         WHERE e.id_granja = $1
         ORDER BY e.fecha DESC`,
        [farmId]
      );
      return rows;
    }
  async findBreedingFemale(farmId, empadreId, hembraId) {
      const { rows } = await this.db.query(
        `SELECT eh.*, e.fecha AS fecha_empadre FROM empadre_hembras eh
         JOIN empadres e ON e.id = eh.id_empadre
         WHERE e.id = $1 AND eh.id_hembra = $2 AND e.id_granja = $3`,
        [empadreId, hembraId, farmId]
      );
      return rows[0] || null;
    }
  async updateBreedingFemaleResult(farmId, empadreId, hembraId, resultado, fecha) {
      const { rows } = await this.db.query(
        `UPDATE empadre_hembras eh SET resultado = $1, fecha_resultado = $5::date
         FROM empadres e
         WHERE eh.id_empadre = e.id AND e.id = $2 AND eh.id_hembra = $3 AND e.id_granja = $4
         RETURNING eh.*`,
        [resultado, empadreId, hembraId, farmId, fecha]
      );
      return rows[0] || null;
    }
  async markFemaleDeceased({ farmId, hembraId, fechaRes, userId }) {
      const client = await this.db.connect();
      try {
        await client.query('BEGIN');
        const id = Number(hembraId);
        const { noDisponibles } = await lockAnimals(client, farmId, [id], ['activo', 'descarte']);
        if (noDisponibles.length) {
          // Ya tenía una salida registrada: no se duplica la mortalidad.
          await client.query('ROLLBACK');
          return;
        }
        const { rows } = await client.query(
          `INSERT INTO mortalidades
            (id_granja, id_animal, fecha, categoria, cantidad, causa, created_by)
           VALUES ($1,$2,$3::date,'reproductora',1,'Murió durante el ciclo de empadre',$4) RETURNING id`,
          [farmId, id, fechaRes, userId]
        );
        await dischargeAnimals(client, 'mortalidad', rows[0].id, [id], {
          fecha: fechaRes,
          motivo: 'Murió durante el ciclo de empadre',
        });
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }
  async getFemaleBreedingCycles(hembraId, farmId) {
      const { rows } = await this.db.query(
        `SELECT e.*, eh.resultado, to_char(eh.fecha_resultado, 'YYYY-MM-DD') AS fecha_resultado, m.codigo AS macho_codigo,
                (SELECT json_agg(json_build_object(
                   'id', p.id, 'fecha', p.fecha,
                   'vivos_m', p.vivos_m, 'vivos_h', p.vivos_h, 'muertos', p.muertos,
                   'pesos', ${pesosSql('parto_pesos', 'p.id')},
                   'destete', (SELECT json_build_object(
                      'fecha', d.fecha,
                      'destetados_m', d.destetados_m, 'destetados_h', d.destetados_h,
                      'muertos', d.muertos,
                      'pesos', ${pesosSql('destete_pesos', 'd.id')}
                    ) FROM destetes d WHERE d.id_parto = p.id LIMIT 1)
                 ) ORDER BY p.fecha)
                 FROM partos p WHERE p.id_hembra = eh.id_hembra AND (p.id_empadre = e.id OR p.id_empadre IS NULL)) AS partos
         FROM empadre_hembras eh
         JOIN empadres e ON e.id = eh.id_empadre
         LEFT JOIN animales m ON m.id = e.id_macho
         WHERE eh.id_hembra = $1 AND e.id_granja = $2
         ORDER BY e.fecha DESC`,
        [hembraId, farmId]
      );
      return rows;
    }
  async getBirthsByFemale(hembraId) {
      const { rows } = await this.db.query(
        `SELECT p.*, d.destetados_m, d.destetados_h
         FROM partos p
         LEFT JOIN destetes d ON d.id_parto = p.id
         WHERE p.id_hembra = $1`,
        [hembraId]
      );
      return rows;
    }
  async getFemalesByCage(jaulaId, farmId) {
      const { rows } = await this.db.query(
        `SELECT an.id, an.codigo, an.sexo, j.codigo AS jaula, ar.nombre AS area, ar.proposito
         FROM animales an
         JOIN recintos j ON j.id = an.id_recinto
         LEFT JOIN areas ar ON ar.id = j.id_area
         WHERE j.id = $1 AND an.id_granja = $2 AND an.estado = 'activo' AND an.sexo = 'H'
         ORDER BY an.codigo`,
        [jaulaId, farmId]
      );
      return rows;
    }
  async getMaleBreedingCycles(machoId, farmId) {
      const { rows } = await this.db.query(
        `SELECT e.id, e.fecha, e.id_recinto, j.codigo AS jaula,${conteosEmpadreSql},
                COALESCE((
                  SELECT json_agg(json_build_object(
                    'id_parto', p.id,
                    'id_hembra', p.id_hembra,
                    'hembra_codigo', ah.codigo,
                    'fecha', p.fecha,
                    'vivos_m', p.vivos_m,
                    'vivos_h', p.vivos_h,
                    'tamano_camada', COALESCE(p.vivos_m,0)+COALESCE(p.vivos_h,0)
                  ) ORDER BY p.fecha)
                  FROM partos p
                  JOIN animales ah ON ah.id = p.id_hembra
                  WHERE p.id_empadre = e.id
                ), '[]'::json) AS partos
         FROM empadres e
         LEFT JOIN recintos j ON j.id = e.id_recinto
         WHERE e.id_macho = $1 AND e.id_granja = $2
         ORDER BY e.fecha DESC`,
        [machoId, farmId]
      );
      return rows;
    }
  async findBreeding(farmId, id) {
      const { rows } = await this.db.query(
        `SELECT * FROM empadres WHERE id = $1 AND id_granja = $2`,
        [id, farmId]
      );
      return rows[0] || null;
    }
  private async pesajeMacho(client, farmId, idMacho, fecha, peso, userId): Promise<number> {
    const { rows } = await client.query(
      `INSERT INTO pesajes (id_granja, id_animal, fecha, peso_gramos, fuera_rango, created_by)
       VALUES ($1,$2,$3::date,$4,false,$5) RETURNING id`,
      [farmId, idMacho, fecha, Number(peso), userId]
    );
    return rows[0].id;
  }
  async closeBreeding({ farmId, userId, emp, id_recinto_retorno, fecha, peso_despues = null }) {
      const client = await this.db.connect();
      try {
        await client.query('BEGIN');
        const jaula = await client.query(
          `SELECT j.id FROM recintos j
           WHERE j.id = $1 AND j.id_granja = $2 AND j.activo = true`,
          [id_recinto_retorno, farmId]
        );
        if (!jaula.rows[0]) {
          await client.query('ROLLBACK');
          return { error: 'La jaula de retorno no es válida' };
        }
        const macho = await client.query(
          `SELECT id, id_recinto FROM animales WHERE id = $1 AND id_granja = $2`,
          [emp.id_macho, farmId]
        );
        await client.query(
          `UPDATE animales SET id_recinto = $1, updated_at = NOW() WHERE id = $2`,
          [id_recinto_retorno, emp.id_macho]
        );
        await client.query(
          `INSERT INTO movimientos
            (tipo, id_animal, id_granja_origen, id_granja_destino,
             id_recinto_origen, id_recinto_destino, fecha, motivo, created_by)
           VALUES ('relocate',$1,$2,$2,$3,$4,$5::date,$6,$7)`,
          [
            emp.id_macho,
            farmId,
            macho.rows[0]?.id_recinto || null,
            id_recinto_retorno,
            fecha,
            `Retorno macho tras empadre #${emp.id}`,
            userId,
          ]
        );
        const idPesajeDespues = peso_despues
          ? await this.pesajeMacho(client, farmId, emp.id_macho, fecha, peso_despues, userId)
          : null;
        await client.query(
          `UPDATE empadres SET estado = 'cerrado',
                  id_pesaje_despues = COALESCE($2::int, id_pesaje_despues), updated_at = NOW()
           WHERE id = $1`,
          [emp.id, idPesajeDespues]
        );
        await client.query('COMMIT');
        return { ok: true, id_empadre: emp.id, id_recinto_retorno };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
  }
}
