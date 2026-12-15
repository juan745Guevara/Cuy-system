import { SalesRepositoryPort } from '../../domain/ports/sales.repository.port';
import { Injectable } from '@nestjs/common';
import { CuyesDepsService } from '../../application/cuyes-deps.service';
import {
  commonValue,
  dischargeAnimals,
  lockAnimals,
} from '../../../shared/animals/animal-discharge';

@Injectable()
export class SalesRepository extends SalesRepositoryPort {
  constructor(private readonly cuyesDeps: CuyesDepsService) { super(); }

  private get db() {
    return this.cuyesDeps.toDeps().db;
  }

  /**
   * CU-03 (FA-3.3): un comprobante de la caja UNAS solo respalda una operación de venta.
   * Bloquea el comprobante durante la transacción (evita que dos ventas simultáneas lo usen)
   * y devuelve la venta previa no anulada que ya lo utilizó, si existe.
   * Los comprobantes son únicos en toda la institución, por eso no se filtra por granja.
   */
  private async comprobanteEnUso(
    client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> },
    c: { tipo: string; serie: string; numero: string },
  ) {
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))::text AS lock`, [
      `venta|${c.tipo}|${c.serie}|${c.numero}`.toUpperCase(),
    ]);
    const { rows } = await client.query(
      `SELECT v.id, v.fecha, g.nombre AS granja
         FROM ventas v JOIN granjas g ON g.id = v.id_granja
        WHERE UPPER(TRIM(v.tipo_comprobante)) = UPPER($1)
          AND UPPER(TRIM(v.serie)) = UPPER($2)
          AND UPPER(TRIM(v.numero)) = UPPER($3)
          AND v.anulado IS NOT TRUE
        LIMIT 1`,
      [c.tipo, c.serie, c.numero],
    );
    return rows[0] || null;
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
      const previa = await this.comprobanteEnUso(client, {
        tipo: String(data.tipo_comprobante),
        serie: String(data.serie),
        numero: String(data.numero),
      });
      if (previa) {
        await client.query('ROLLBACK');
        return { error: 'COMPROBANTE_DUPLICADO', venta_previa: previa };
      }
      // CU-03 (FA-3.4): solo se venden animales que siguen activos; si alguno ya salió
      // mientras tanto, no se guarda nada.
      const ids = data.ids as number[];
      const { animales, noDisponibles } = await lockAnimals(client, farmId, ids, ['activo']);
      if (noDisponibles.length) {
        await client.query('ROLLBACK');
        return { error: 'ANIMAL_NO_DISPONIBLE', no_disponibles: noDisponibles };
      }
      const { rows } = await client.query(
        `INSERT INTO ventas
          (id_granja, id_animal, fecha, clasificacion, categoria, cantidad, comprador, precio,
           tipo_comprobante, serie, numero, observaciones, created_by)
         VALUES ($1,$2,$3::date,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [
          farmId,
          ids.length === 1 ? ids[0] : null,
          data.fecha,
          commonValue(animales, 'raza'),
          commonValue(animales, 'categoria'),
          ids.length,
          data.comprador || null,
          data.precio || null,
          data.tipo_comprobante || null,
          data.serie || null,
          data.numero || null,
          data.observaciones || null,
          userId,
        ],
      );
      await dischargeAnimals(client, 'venta', rows[0].id, ids, {
        fecha: data.fecha,
        motivo: 'Venta',
      });
      await client.query('COMMIT');
      return { venta: rows[0] };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listDiscards(farmId: number) {
    const { rows } = await this.db.query(
      `SELECT c.nombre AS categoria,
              COUNT(*)::int AS cantidad,
              COALESCE(json_agg(an.id ORDER BY an.codigo), '[]') AS id_animales
       FROM animales an
       LEFT JOIN categorias c ON c.id = an.id_categoria
       WHERE an.id_granja = $1 AND an.estado = 'descarte'
       GROUP BY c.nombre
       ORDER BY c.nombre`,
      [farmId],
    );
    return rows;
  }

  async sellDiscards(params: {
    farmId: number;
    userId: number;
    fecha: string;
    comprador?: string;
    precio?: number;
    ids: number[];
    comprobante: { tipo: string; serie: string; numero: string };
  }) {
    const { farmId, userId, fecha, comprador, precio, ids, comprobante } = params;
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const previa = await this.comprobanteEnUso(client, comprobante);
      if (previa) {
        await client.query('ROLLBACK');
        return { error: 'COMPROBANTE_DUPLICADO', venta_previa: previa };
      }
      const { animales, noDisponibles } = await lockAnimals(client, farmId, ids, ['descarte']);
      if (noDisponibles.length) {
        await client.query('ROLLBACK');
        return {
          error: 'Algunos animales no están marcados como descarte',
          animales: noDisponibles,
        };
      }
      const creados: unknown[] = [];
      for (const a of animales) {
        const { rows } = await client.query(
          `INSERT INTO ventas
            (id_granja, id_animal, fecha, clasificacion, categoria, cantidad, comprador, precio,
             tipo_comprobante, serie, numero, created_by)
           VALUES ($1,$2,$3::date,'descarte','descarte',1,$4,$5,$6,$7,$8,$9) RETURNING *`,
          [
            farmId, a.id, fecha, comprador || null, precio || null,
            comprobante.tipo, comprobante.serie, comprobante.numero, userId,
          ],
        );
        await dischargeAnimals(client, 'venta', rows[0].id, [a.id], {
          fecha,
          motivo: 'Venta de descarte agrupado',
        });
        creados.push(rows[0]);
      }
      await client.query('COMMIT');
      return { ventas: creados };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async list(farmId: number) {
    const { rows } = await this.db.query(
      `SELECT v.*,
              (SELECT COALESCE(json_agg(a.codigo ORDER BY a.codigo), '[]')
                 FROM venta_animales va JOIN animales a ON a.id = va.id_animal
                WHERE va.id_venta = v.id) AS animales
         FROM ventas v
        WHERE v.id_granja = $1
        ORDER BY v.fecha DESC, v.id DESC`,
      [farmId],
    );
    return rows;
  }
}
