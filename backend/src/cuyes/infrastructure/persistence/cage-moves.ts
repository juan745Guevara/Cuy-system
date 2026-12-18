/**
 * Jaulas y traslados dentro de una granja. Lo usan Movimientos y el destete para que un
 * traslado se guarde igual venga de donde venga. Se ejecuta con el cliente de quien llama.
 */
type Sql = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };

export type CageWithOccupancy = {
  id: number;
  codigo: string;
  capacidad_maxima: number | null;
  id_area: number | null;
  area: string | null;
  proposito: string | null;
  id_granja: number;
  ocupacion: number;
};

/** Jaula activa de la granja con los animales activos que tiene ahora. */
export async function findCage(
  q: Sql,
  idJaula: unknown,
  farmId: unknown,
): Promise<CageWithOccupancy | null> {
  const { rows } = await q.query(
    `SELECT j.id, j.codigo, j.capacidad_maxima, j.id_area, a.nombre AS area,
            a.proposito, j.id_granja,
            (SELECT COUNT(*)::int FROM animales an
              WHERE an.id_recinto = j.id AND an.estado = 'activo') AS ocupacion
     FROM recintos j
     LEFT JOIN areas a ON a.id = j.id_area
     WHERE j.id = $1 AND j.id_granja = $2 AND j.activo = true`,
    [idJaula, farmId],
  );
  return rows[0] || null;
}

/** Mueve el animal a otra jaula de la misma granja y deja el movimiento en el historial. */
export async function relocateAnimal(
  client: Sql,
  m: {
    farmId: number;
    userId: number;
    idAnimal: number;
    idJaulaOrigen: number | null;
    idJaulaDestino: number;
    fecha: unknown;
    motivo: string | null;
    excedio: boolean;
    avisoArea: boolean;
  },
) {
  const { rows } = await client.query(
    `INSERT INTO movimientos
      (tipo, id_animal, id_granja_origen, id_granja_destino,
       id_recinto_origen, id_recinto_destino, fecha, motivo,
       excedio_capacidad, aviso_area, created_by)
     VALUES ('relocate',$1,$2,$2,$3,$4,$5::date,$6,$7,$8,$9) RETURNING *`,
    [m.idAnimal, m.farmId, m.idJaulaOrigen, m.idJaulaDestino, m.fecha, m.motivo,
     m.excedio, m.avisoArea, m.userId],
  );
  await client.query(`UPDATE animales SET id_recinto = $1, updated_at = NOW() WHERE id = $2`, [
    m.idJaulaDestino,
    m.idAnimal,
  ]);
  return rows[0];
}
