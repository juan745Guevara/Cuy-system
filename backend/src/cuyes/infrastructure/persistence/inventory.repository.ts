import {
  InventoryRepositoryPort,
  NewInventoryCount,
} from '../../domain/ports/inventory.repository.port';
import { Injectable } from '@nestjs/common';
import { CuyesDepsService } from '../../application/cuyes-deps.service';
import { salidasVigentesSql } from '../../../shared/animals/animal-discharge';
import { nacimientosSql } from './nacimientos.sql';

@Injectable()
export class InventoryRepository extends InventoryRepositoryPort {
  constructor(private readonly cuyesDeps: CuyesDepsService) { super(); }

  private get db() {
    return this.cuyesDeps.toDeps().db;
  }

  /**
   * Población de la granja al cierre de una fecha.
   * - Entra desde su fecha de nacimiento; sin ella, desde que se cargó.
   * - Sale con su baja (muerte, venta o descarte) posterior a la fecha.
   * - La granja es la que tenía ese día: destino de la última transferencia
   *   hasta esa fecha, u origen de la primera posterior, o la actual.
   */
  async populationAt(farmId: number, fechaHasta: string) {
    const { rows } = await this.db.query(
      `SELECT COALESCE(r.nombre, 'Sin raza') AS raza,
              COALESCE(c.nombre, 'Sin categoría') AS categoria,
              a.sexo,
              COUNT(*)::int AS cantidad
       FROM animales a
       LEFT JOIN razas r ON r.id = a.id_raza
       LEFT JOIN categorias c ON c.id = a.id_categoria
       WHERE (a.id_granja = $1 OR EXISTS (
                SELECT 1 FROM movimientos m
                WHERE m.id_animal = a.id AND m.tipo = 'transfer'
                  AND (m.id_granja_origen = $1 OR m.id_granja_destino = $1)))
         AND COALESCE(
               (SELECT m.id_granja_destino FROM movimientos m
                WHERE m.id_animal = a.id AND m.tipo = 'transfer' AND m.fecha <= $2::date
                ORDER BY m.fecha DESC, m.id DESC LIMIT 1),
               (SELECT m.id_granja_origen FROM movimientos m
                WHERE m.id_animal = a.id AND m.tipo = 'transfer' AND m.fecha > $2::date
                ORDER BY m.fecha, m.id LIMIT 1),
               a.id_granja) = $1
         AND COALESCE(a.fecha_nacimiento, a.created_at::date) <= $2::date
         AND (
           a.estado = 'activo'
           OR (a.fecha_baja IS NOT NULL AND a.fecha_baja > $2::date)
         )
       GROUP BY r.nombre, c.nombre, a.sexo
       ORDER BY r.nombre, c.nombre, a.sexo`,
      [farmId, fechaHasta],
    );
    return rows;
  }

  async activeDetail(farmId: number) {
    const { rows } = await this.db.query(
      `SELECT a.id, a.codigo, a.sexo, a.estado,
              r.nombre AS raza, c.nombre AS categoria, j.codigo AS jaula
       FROM animales a
       LEFT JOIN razas r ON r.id = a.id_raza
       LEFT JOIN categorias c ON c.id = a.id_categoria
       LEFT JOIN recintos j ON j.id = a.id_recinto
       WHERE a.id_granja = $1 AND a.estado = 'activo'
       ORDER BY r.nombre, c.nombre, a.codigo
       LIMIT 500`,
      [farmId],
    );
    return rows;
  }

  async birthsInPeriod(farmId: number, ini: string, fin: string) {
    const { rows } = await this.db.query(
      `SELECT COALESCE(SUM(total),0)::int AS nacimientos,
              COALESCE(SUM(vivos_m),0)::int AS nac_m,
              COALESCE(SUM(vivos_h),0)::int AS nac_h,
              COALESCE(SUM(muertos),0)::int AS nac_muertos
       FROM ${nacimientosSql} n
       WHERE id_granja = $1 AND fecha BETWEEN $2::date AND $3::date`,
      [farmId, ini, fin],
    );
    return rows[0];
  }

  async mortalityInPeriod(farmId: number, ini: string, fin: string) {
    const { rows } = await this.db.query(
      `SELECT COALESCE(SUM(cantidad),0)::int AS mortalidad,
              COALESCE(categoria,'Sin categoría') AS categoria
       FROM ${salidasVigentesSql('mortalidad')} s
       WHERE id_granja = $1 AND fecha BETWEEN $2::date AND $3::date
       GROUP BY COALESCE(categoria,'Sin categoría')`,
      [farmId, ini, fin],
    );
    return rows;
  }

  async salesInPeriod(farmId: number, ini: string, fin: string) {
    const { rows } = await this.db.query(
      `SELECT COALESCE(SUM(cantidad),0)::int AS ventas,
              COALESCE(categoria,'Sin categoría') AS categoria
       FROM ${salidasVigentesSql('venta')} s
       WHERE id_granja = $1 AND fecha BETWEEN $2::date AND $3::date
       GROUP BY COALESCE(categoria,'Sin categoría')`,
      [farmId, ini, fin],
    );
    return rows;
  }

  async transfersInPeriod(farmId: number, ini: string, fin: string) {
    const { rows } = await this.db.query(
      `SELECT
         COALESCE(SUM(CASE WHEN tipo = 'transfer' AND id_granja_destino = $1 THEN 1 ELSE 0 END),0)::int AS tin,
         COALESCE(SUM(CASE WHEN tipo = 'transfer' AND id_granja_origen = $1 THEN 1 ELSE 0 END),0)::int AS tout
       FROM movimientos
       WHERE tipo = 'transfer'
         AND fecha BETWEEN $2::date AND $3::date
         AND (id_granja_origen = $1 OR id_granja_destino = $1)`,
      [farmId, ini, fin],
    );
    return rows[0];
  }

  async byArea(farmId: number) {
    const { rows } = await this.db.query(
      `SELECT a.id AS id_area, a.nombre AS area, a.proposito,
              j.id AS id_recinto, j.codigo AS jaula, j.capacidad_maxima,
              COUNT(an.id) FILTER (WHERE an.estado = 'activo')::int AS ocupacion,
              COUNT(an.id) FILTER (WHERE an.estado = 'activo' AND an.sexo = 'H')::int AS hembras,
              COUNT(an.id) FILTER (WHERE an.estado = 'activo' AND an.sexo = 'M')::int AS machos
       FROM areas a
       LEFT JOIN recintos j ON j.id_area = a.id AND j.activo = true
       LEFT JOIN animales an ON an.id_recinto = j.id
       WHERE a.id_granja = $1 AND a.activo = true
       GROUP BY a.id, a.nombre, a.proposito, j.id, j.codigo, j.capacidad_maxima
       ORDER BY a.nombre, j.codigo`,
      [farmId],
    );
    return rows;
  }

  async byCategoryArea(farmId: number) {
    const { rows } = await this.db.query(
      `SELECT COALESCE(c.nombre, 'Sin categoría') AS categoria,
              ar.nombre AS area, a.sexo, COUNT(*)::int AS cantidad
       FROM animales a
       LEFT JOIN categorias c ON c.id = a.id_categoria
       LEFT JOIN recintos j ON j.id = a.id_recinto
       LEFT JOIN areas ar ON ar.id = j.id_area
       WHERE a.id_granja = $1 AND a.estado = 'activo'
       GROUP BY c.nombre, ar.nombre, a.sexo
       ORDER BY ar.nombre, c.nombre, a.sexo`,
      [farmId],
    );
    return rows;
  }

  async consolidatedFarms(farmIds: number[], year: number, month: number, especieId: number | null = null) {
    const { rows } = await this.db.query(
      `SELECT g.id, g.nombre, g.id_especie, e.nombre AS especie,
              (SELECT COUNT(*)::int FROM animales a WHERE a.id_granja = g.id AND a.estado = 'activo') AS poblacion,
              (SELECT COALESCE(SUM(n.total),0)::int FROM ${nacimientosSql} n
                WHERE n.id_granja = g.id
                  AND EXTRACT(YEAR FROM n.fecha) = $2
                  AND EXTRACT(MONTH FROM n.fecha) = $3) AS nacimientos,
              (SELECT COALESCE(SUM(cantidad),0)::int FROM mortalidades m
                WHERE m.id_granja = g.id AND m.anulado IS NOT TRUE
                  AND EXTRACT(YEAR FROM m.fecha) = $2
                  AND EXTRACT(MONTH FROM m.fecha) = $3) AS mortalidad,
              (SELECT COALESCE(SUM(cantidad),0)::int FROM ventas v
                WHERE v.id_granja = g.id AND v.anulado IS NOT TRUE
                  AND EXTRACT(YEAR FROM v.fecha) = $2
                  AND EXTRACT(MONTH FROM v.fecha) = $3) AS ventas
       FROM granjas g
       JOIN especies e ON e.id = g.id_especie
       WHERE g.id = ANY($1::int[]) AND g.activo = true
         AND ($4::int IS NULL OR g.id_especie = $4::int)
       ORDER BY e.nombre, g.nombre`,
      [farmIds, year, month, especieId],
    );
    return rows;
  }

  /* ---------------- Conteo físico por jaula (CU-06) ---------------- */

  async findActiveCage(farmId: number, jaulaId: number) {
    const { rows } = await this.db.query(
      `SELECT id, codigo FROM recintos WHERE id = $1 AND id_granja = $2 AND activo = true`,
      [jaulaId, farmId],
    );
    return rows[0] || null;
  }

  async countRegisteredBySex(farmId: number, jaulaId: number) {
    const { rows } = await this.db.query(
      `SELECT COUNT(*) FILTER (WHERE sexo = 'M')::int AS machos,
              COUNT(*) FILTER (WHERE sexo = 'H')::int AS hembras
         FROM animales
        WHERE id_granja = $1 AND id_recinto = $2 AND estado = 'activo'`,
      [farmId, jaulaId],
    );
    return { machos: rows[0]?.machos ?? 0, hembras: rows[0]?.hembras ?? 0 };
  }

  async insertCount(d: NewInventoryCount) {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO conteos_inventario
           (id_granja, id_recinto, fecha, contados_m, contados_h, registrados_m, registrados_h,
            observaciones, created_by)
         VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          d.farmId, d.jaulaId, d.fecha, d.contadosM, d.contadosH,
          d.registradosM, d.registradosH, d.observaciones, d.userId,
        ],
      );
      for (const [i, peso] of d.pesos.entries()) {
        if (peso === null) continue;
        await client.query(
          `INSERT INTO conteo_pesos (id_conteo, orden, peso_gramos) VALUES ($1, $2, $3)`,
          [rows[0].id, i + 1, peso],
        );
      }
      await client.query('COMMIT');
      return { ...rows[0], pesos_muestra: d.pesos };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /** Lista conteos con la diferencia y el peso promedio calculados (no se almacenan). */
  async listCounts(farmId: number, filters: { desde?: string; hasta?: string; jaulaId?: number }) {
    const params: unknown[] = [farmId];
    let sql = `
      SELECT c.*, j.codigo AS jaula, a.nombre AS area, u.nombre AS registrado_por,
             (c.contados_m + c.contados_h) AS total_contado,
             (c.registrados_m + c.registrados_h) AS total_registrado,
             (c.contados_m + c.contados_h) - (c.registrados_m + c.registrados_h) AS diferencia,
             (SELECT ROUND(AVG(w.peso_gramos), 2) FROM conteo_pesos w WHERE w.id_conteo = c.id) AS peso_promedio
        FROM conteos_inventario c
        JOIN recintos j ON j.id = c.id_recinto
        LEFT JOIN areas a ON a.id = j.id_area
        LEFT JOIN usuarios u ON u.id = c.created_by
       WHERE c.id_granja = $1`;
    if (filters.desde) {
      params.push(filters.desde);
      sql += ` AND c.fecha >= $${params.length}::date`;
    }
    if (filters.hasta) {
      params.push(filters.hasta);
      sql += ` AND c.fecha <= $${params.length}::date`;
    }
    if (filters.jaulaId) {
      params.push(filters.jaulaId);
      sql += ` AND c.id_recinto = $${params.length}`;
    }
    sql += ' ORDER BY c.fecha DESC, c.id DESC LIMIT 200';
    const { rows } = await this.db.query(sql, params);
    return rows;
  }
}
