/**
 * Salida de animales de la población (venta o mortalidad) y su reversión.
 * Es el único lugar que cambia el estado del animal y guarda el detalle que permite anular.
 * Todas las funciones se ejecutan dentro de la transacción de quien las llama.
 */
export type SqlClient = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
};

export type SalidaTipo = 'venta' | 'mortalidad';

export type AnimalSalida = {
  id: number;
  codigo: string;
  estado: string;
  id_recinto: number | null;
  categoria: string | null;
  raza: string | null;
};

const SALIDAS = {
  venta: {
    registro: 'ventas',
    detalle: 'venta_animales',
    fk: 'id_venta',
    estado: 'baja_venta',
  },
  mortalidad: {
    registro: 'mortalidades',
    detalle: 'mortalidad_animales',
    fk: 'id_mortalidad',
    estado: 'baja_muerte',
  },
} as const;

/** Bloquea los animales pedidos e informa cuáles no están en un estado permitido. */
export async function lockAnimals(
  client: SqlClient,
  farmId: number,
  ids: number[],
  estados: string[],
): Promise<{ animales: AnimalSalida[]; noDisponibles: number[] }> {
  const { rows } = await client.query(
    `SELECT a.id, a.codigo, a.estado, a.id_recinto, c.nombre AS categoria, r.nombre AS raza
       FROM animales a
       LEFT JOIN categorias c ON c.id = a.id_categoria
       LEFT JOIN razas r ON r.id = a.id_raza
      WHERE a.id_granja = $1 AND a.id = ANY($2::int[]) AND a.estado = ANY($3::text[])
      ORDER BY a.id
        FOR UPDATE OF a`,
    [farmId, ids, estados],
  );
  const encontrados = new Set(rows.map((a) => Number(a.id)));
  return { animales: rows, noDisponibles: ids.filter((id) => !encontrados.has(id)) };
}

/** Valor que comparten todos los animales; `null` si son distintos. */
export function commonValue<K extends keyof AnimalSalida>(
  animales: AnimalSalida[],
  campo: K,
): AnimalSalida[K] | null {
  const valores = new Set(animales.map((a) => a[campo]));
  return valores.size === 1 ? animales[0][campo] : null;
}

/** Da de baja los animales y guarda cómo estaban antes. */
export async function dischargeAnimals(
  client: SqlClient,
  tipo: SalidaTipo,
  idRegistro: number,
  ids: number[],
  { fecha, motivo }: { fecha: unknown; motivo: unknown },
) {
  if (!ids.length) return;
  const { detalle, fk, estado } = SALIDAS[tipo];
  await client.query(
    `INSERT INTO ${detalle}
       (${fk}, id_animal, id_categoria, estado_previo, fecha_baja_previa, motivo_baja_previo)
     SELECT $1::int, id, id_categoria, estado, fecha_baja, motivo_baja
       FROM animales WHERE id = ANY($2::int[])`,
    [idRegistro, ids],
  );
  await client.query(
    `UPDATE animales SET estado = $1, fecha_baja = $2::date, motivo_baja = $3, updated_at = NOW()
      WHERE id = ANY($4::int[])`,
    [estado, fecha, motivo, ids],
  );
}

/**
 * Devuelve a la población los animales de un registro anulado. Se omiten los que ya no
 * corresponden a esa salida (código reutilizado o con una salida posterior vigente).
 */
export async function restoreAnimals(
  client: SqlClient,
  tipo: SalidaTipo,
  idRegistro: number,
): Promise<number[]> {
  const { registro, detalle, fk, estado } = SALIDAS[tipo];
  const { rows } = await client.query(
    `UPDATE animales a
        SET estado = d.estado_previo, fecha_baja = d.fecha_baja_previa,
            motivo_baja = d.motivo_baja_previo, updated_at = NOW()
       FROM ${detalle} d
      WHERE d.${fk} = $1 AND a.id = d.id_animal AND a.estado = $2
        AND NOT EXISTS (
          SELECT 1 FROM ${detalle} d2 JOIN ${registro} r2 ON r2.id = d2.${fk}
           WHERE d2.id_animal = a.id AND d2.${fk} > d.${fk} AND r2.anulado IS NOT TRUE)
      RETURNING a.id`,
    [idRegistro, estado],
  );
  return rows.map((r) => Number(r.id));
}

/**
 * Subconsulta con las salidas vigentes por categoría: columnas `id_granja`, `fecha`,
 * `categoria` y `cantidad`. Excluye los registros anulados. Si el lote mezcla categorías,
 * se reparte según la categoría que tenía cada animal al salir.
 */
export function salidasVigentesSql(tipo: SalidaTipo): string {
  const { registro, detalle, fk } = SALIDAS[tipo];
  return `(
    SELECT s.id_granja, s.fecha, s.categoria, s.cantidad
      FROM ${registro} s
     WHERE s.anulado IS NOT TRUE
       AND (s.categoria IS NOT NULL
            OR NOT EXISTS (SELECT 1 FROM ${detalle} d WHERE d.${fk} = s.id))
    UNION ALL
    SELECT s.id_granja, s.fecha, c.nombre, 1
      FROM ${registro} s
      JOIN ${detalle} d ON d.${fk} = s.id
      LEFT JOIN categorias c ON c.id = d.id_categoria
     WHERE s.anulado IS NOT TRUE AND s.categoria IS NULL
  )`;
}
