/**
 * Código automático del animal (issue #37): `UM` + número para machos y `UH` + número para
 * hembras, por granja. Ejemplos: UM01, UH02, UH100.
 *
 * El último número usado vive en `codigo_secuencias`. Tomar el siguiente bloquea esa fila hasta
 * el fin de la transacción, así que dos registros simultáneos nunca reciben el mismo número.
 * La numeración continúa desde el mayor código que ya exista en la granja, y un número
 * entregado no se vuelve a usar aunque el animal se dé de baja o se venda.
 */
type Consulta = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };
export type Sexo = 'M' | 'H';

export const PREFIJO_CODIGO: Record<Sexo, string> = { M: 'UM', H: 'UH' };

export function formatearCodigo(sexo: Sexo, numero: number): string {
  return PREFIJO_CODIGO[sexo] + String(numero).padStart(2, '0');
}

/** Mayor número con ese prefijo entre los animales de la granja, más uno. */
const SIGUIENTE_EXISTENTE = `(SELECT COALESCE(MAX(substring(codigo_norm FROM '^' || $2::text || '([0-9]{1,9})$')::int), 0) + 1
     FROM animales WHERE id_granja = $1)`;

/** Reserva y devuelve el código del próximo animal. Úsese dentro de la transacción del alta. */
export async function siguienteCodigo(db: Consulta, farmId: number, sexo: Sexo): Promise<string> {
  const { rows } = await db.query(
    `INSERT INTO codigo_secuencias (id_granja, prefijo, ultimo)
     VALUES ($1, $2::text, ${SIGUIENTE_EXISTENTE})
     ON CONFLICT (id_granja, prefijo) DO UPDATE
       SET ultimo = GREATEST(codigo_secuencias.ultimo + 1, EXCLUDED.ultimo)
     RETURNING ultimo`,
    [farmId, PREFIJO_CODIGO[sexo]],
  );
  return formatearCodigo(sexo, Number(rows[0].ultimo));
}

/** El código que recibiría el próximo animal, sin reservarlo (para mostrarlo en el formulario). */
export async function proximoCodigo(db: Consulta, farmId: number, sexo: Sexo): Promise<string> {
  const { rows } = await db.query(
    `SELECT GREATEST(
       COALESCE((SELECT ultimo FROM codigo_secuencias WHERE id_granja = $1 AND prefijo = $2::text), 0) + 1,
       ${SIGUIENTE_EXISTENTE}) AS n`,
    [farmId, PREFIJO_CODIGO[sexo]],
  );
  return formatearCodigo(sexo, Number(rows[0].n));
}
