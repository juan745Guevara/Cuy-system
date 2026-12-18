import { BirthsRepositoryPort } from '../../domain/ports/births.repository.port';
import { Injectable } from '@nestjs/common';
import { CuyesDepsService } from '../../application/cuyes-deps.service';
import { siguienteCodigo, type Sexo } from '../../../shared/database/codigo-animal';
import { insertarPesos, pesosSql, type PesoCria } from '../../../shared/database/pesos.sql';

@Injectable()
export class BirthsRepository extends BirthsRepositoryPort {
  constructor(private readonly cuyesDeps: CuyesDepsService) { super(); }

  private get db() {
    return this.cuyesDeps.toDeps().db;
  }

  private async catId(client: any, farmId: number, nombre: string) {
    const { rows } = await client.query(
      `SELECT c.id FROM categorias c
       JOIN granjas g ON g.id_especie = c.id_especie
       WHERE g.id = $1 AND LOWER(c.nombre) = LOWER($2) AND c.activo = true LIMIT 1`,
      [farmId, nombre],
    );
    return rows[0]?.id || null;
  }

  async findActiveFemale(farmId: number, hembraId: number) {
    const { rows } = await this.db.query(
      `SELECT * FROM animales WHERE id=$1 AND id_granja=$2 AND sexo='H' AND estado='activo'`,
      [hembraId, farmId],
    );
    return rows[0] || null;
  }

  async createBirth(params: {
    farmId: number;
    userId: number;
    data: Record<string, unknown>;
  }) {
    const { farmId, userId, data } = params;
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO partos
          (id_granja, id_hembra, id_empadre, fecha, vivos_m, vivos_h, muertos, created_by)
         VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8) RETURNING *`,
        [
          farmId,
          data.id_hembra,
          data.id_empadre || null,
          data.fecha,
          data.vm,
          data.vh,
          data.mu,
          userId,
        ],
      );
      const pesos = data.pesos as PesoCria[];
      const parto = { ...rows[0], pesos };
      await insertarPesos(client, 'parto_pesos', parto.id, pesos);

      if (data.id_empadre) {
        await client.query(
          `UPDATE empadre_hembras SET resultado = 'prenez',
                  fecha_resultado = COALESCE(fecha_resultado, $3::date)
           WHERE id_empadre = $1 AND id_hembra = $2`,
          [data.id_empadre, data.id_hembra, data.fecha],
        );
      }

      const idGazapo = await this.catId(client, farmId, 'gazapo');
      const madre = data.madre as any;
      const idReproductora = await this.catId(client, farmId, 'reproductora');
      if (idReproductora && madre.id_categoria !== idReproductora) {
        await client.query(
          `UPDATE animales SET id_categoria = $1, updated_at = NOW() WHERE id = $2`,
          [idReproductora, data.id_hembra],
        );
      }

      // Los nacidos muertos no llegan a ser animales de la población: su mortalidad va por
      // cantidad y se distingue con el tipo «neonatal».
      if (Number(data.mu) > 0) {
        await client.query(
          `INSERT INTO mortalidades
             (id_granja, fecha, clasificacion, categoria, cantidad, causa, tipo, id_recinto, created_by)
           VALUES ($1,$2::date,(SELECT nombre FROM razas WHERE id = $3),'gazapo',$4,$5,'neonatal',$6,$7)`,
          [
            farmId,
            data.fecha,
            madre.id_raza,
            data.mu,
            `Nacidos muertos (parto #${parto.id})`,
            madre.id_recinto,
            userId,
          ],
        );
      }

      const normalizeCodigo = data.normalizeCodigo as (c: string) => string;
      const crias: unknown[] = [];
      const porSexo: [Sexo, number][] = [['M', Number(data.vm) || 0], ['H', Number(data.vh) || 0]];
      for (const [sexo, vivas] of porSexo) {
        for (let orden = 1; orden <= vivas; orden += 1) {
          // Cada cría recibe su código UM/UH en la transacción del parto (issue #37).
          const codigo = await siguienteCodigo(client, farmId, sexo);
          const ins = await client.query(
            `INSERT INTO animales
              (id_granja, codigo, codigo_norm, sexo, id_raza, id_categoria, id_recinto,
               fecha_nacimiento, created_by, id_parto_origen)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8::date,$9,$10) RETURNING id, codigo, sexo`,
            [
              farmId,
              codigo,
              normalizeCodigo(codigo),
              sexo,
              madre.id_raza,
              idGazapo,
              madre.id_recinto,
              data.fecha,
              userId,
              parto.id,
            ],
          );
          crias.push(ins.rows[0]);
          const peso = pesos.find((p) => p.sexo === sexo && p.orden === orden);
          if (peso) {
            await client.query(
              `INSERT INTO pesajes (id_granja, id_animal, fecha, peso_gramos, fuera_rango, created_by)
               VALUES ($1,$2,$3::date,$4,false,$5)`,
              [farmId, ins.rows[0].id, data.fecha, peso.peso_gramos, userId],
            );
          }
        }
      }

      await client.query('COMMIT');
      return { parto, crias };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listBirths(farmId: number) {
    const { rows } = await this.db.query(
      `SELECT p.*, a.codigo AS hembra_codigo, ${pesosSql('parto_pesos', 'p.id')} AS pesos
       FROM partos p JOIN animales a ON a.id = p.id_hembra
       WHERE p.id_granja = $1
       ORDER BY p.fecha DESC`,
      [farmId],
    );
    return rows;
  }
}
