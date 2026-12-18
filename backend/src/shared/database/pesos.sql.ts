/** Peso de una cría en su parto o en su destete; `orden` es su posición dentro de su sexo. */
export type PesoCria = { sexo: string; orden: number; peso_gramos: number };

type TablaPesos = 'parto_pesos' | 'destete_pesos';
const CLAVE: Record<TablaPesos, string> = { parto_pesos: 'id_parto', destete_pesos: 'id_destete' };

/** Subconsulta con los pesos de un parto o destete como arreglo JSON; `[]` si no se pesó ninguna cría. */
export function pesosSql(tabla: TablaPesos, id: string): string {
  return `COALESCE((
    SELECT json_agg(json_build_object('sexo', w.sexo, 'orden', w.orden, 'peso_gramos', w.peso_gramos)
                    ORDER BY w.sexo DESC, w.orden)
      FROM ${tabla} w WHERE w.${CLAVE[tabla]} = ${id}), '[]'::json)`;
}

/** Guarda los pesos de un parto o destete dentro de la transacción de quien la llama. */
export async function insertarPesos(
  client: { query: (sql: string, params?: unknown[]) => Promise<unknown> },
  tabla: TablaPesos,
  id: number,
  pesos: PesoCria[],
) {
  for (const p of pesos) {
    await client.query(
      `INSERT INTO ${tabla} (${CLAVE[tabla]}, sexo, orden, peso_gramos) VALUES ($1,$2,$3,$4)`,
      [id, p.sexo, p.orden, p.peso_gramos],
    );
  }
}
