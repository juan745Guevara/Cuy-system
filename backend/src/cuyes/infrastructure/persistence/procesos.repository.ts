import { Injectable } from '@nestjs/common';
import { ProcesosRepositoryPort } from '../../domain/ports/procesos.repository.port';
import { CuyesDepsService } from '../../application/cuyes-deps.service';

@Injectable()
export class ProcesosRepository extends ProcesosRepositoryPort {
  constructor(private readonly cuyesDeps: CuyesDepsService) {
    super();
  }

  private get db() {
    return this.cuyesDeps.toDeps().db;
  }

  /**
   * Contadores del mes de `hoy` (YYYY-MM-DD, en la zona de la granja) para la vista
   * de flujo. Se pasa la fecha en vez de usar CURRENT_DATE para que el mes no cambie
   * antes de tiempo si la base está en otra zona horaria.
   *
   * Preñadas: al registrar el parto el resultado del empadre sigue en «prenez», así que
   * se cuentan solo las que no tienen un parto desde la fecha de ese empadre.
   *
   * Sin `conVentas` no se consulta ni se devuelve la fase de ventas.
   */
  async resumenFases(farmId: number, hoy: string, conVentas = true) {
    const mes = (col: string) => `date_trunc('month', ${col}) = date_trunc('month', $2::date)`;
    const reproductor = `LOWER(COALESCE(c.nombre, '')) LIKE '%reproduct%'`;
    const [crianza, reproduccion, ventas] = await Promise.all([
      this.db.query(
        `SELECT
           (SELECT COALESCE(SUM(COALESCE(p.vivos_m, 0) + COALESCE(p.vivos_h, 0)), 0)::int FROM partos p
             WHERE p.id_granja = $1 AND ${mes('p.fecha')}) AS nacimientos_mes,
           (SELECT COUNT(*)::int FROM destetes d
             JOIN partos p ON p.id = d.id_parto
             WHERE p.id_granja = $1 AND ${mes('d.fecha')}) AS destetes_mes,
           (SELECT COALESCE(SUM(m.cantidad), 0)::int FROM mortalidades m
             WHERE m.id_granja = $1 AND m.anulado IS NOT TRUE AND ${mes('m.fecha')}) AS mortalidad_mes,
           (SELECT COUNT(*)::int FROM animales a
             LEFT JOIN categorias c ON c.id = a.id_categoria
             WHERE a.id_granja = $1 AND a.estado = 'activo'
               AND NOT ${reproductor} AND LOWER(COALESCE(c.nombre, '')) <> 'descarte') AS crias_en_crianza`,
        [farmId, hoy],
      ),
      this.db.query(
        `SELECT
           (SELECT COUNT(*)::int FROM animales a
             LEFT JOIN categorias c ON c.id = a.id_categoria
             WHERE a.id_granja = $1 AND a.estado = 'activo' AND a.sexo = 'H' AND ${reproductor}) AS reproductoras,
           (SELECT COUNT(*)::int FROM animales a
             LEFT JOIN categorias c ON c.id = a.id_categoria
             WHERE a.id_granja = $1 AND a.estado = 'activo' AND a.sexo = 'M' AND ${reproductor}) AS reproductores,
           (SELECT COUNT(*)::int FROM empadres e
             WHERE e.id_granja = $1 AND ${mes('e.fecha')}) AS empadres_mes,
           (SELECT COUNT(DISTINCT eh.id_hembra)::int FROM empadre_hembras eh
             JOIN empadres e ON e.id = eh.id_empadre
             JOIN animales a ON a.id = eh.id_hembra AND a.estado = 'activo'
             WHERE e.id_granja = $1 AND eh.resultado = 'prenez'
               AND NOT EXISTS (SELECT 1 FROM partos p
                                WHERE p.id_hembra = eh.id_hembra AND p.fecha >= e.fecha)) AS hembras_prenadas,
           (SELECT COUNT(*)::int FROM partos p
             WHERE p.id_granja = $1 AND ${mes('p.fecha')}) AS partos_mes`,
        [farmId, hoy],
      ),
      conVentas && this.db.query(
        `SELECT
           (SELECT COUNT(*)::int FROM ventas v
             WHERE v.id_granja = $1 AND v.anulado IS NOT TRUE AND ${mes('v.fecha')}) AS ventas_mes,
           (SELECT COALESCE(SUM(v.cantidad), 0)::int FROM ventas v
             WHERE v.id_granja = $1 AND v.anulado IS NOT TRUE AND ${mes('v.fecha')}) AS cuyes_vendidos_mes,
           (SELECT COALESCE(SUM(v.precio), 0)::float FROM ventas v
             WHERE v.id_granja = $1 AND v.anulado IS NOT TRUE AND ${mes('v.fecha')}) AS ingresos_mes,
           (SELECT COUNT(*)::int FROM animales a
             WHERE a.id_granja = $1 AND a.estado = 'descarte') AS descartes_pendientes`,
        [farmId, hoy],
      ),
    ]);

    return {
      mes: hoy.slice(0, 7),
      fase_crianza: crianza.rows[0],
      fase_reproduccion: reproduccion.rows[0],
      ...(ventas && { fase_ventas: ventas.rows[0] }),
    };
  }
}
