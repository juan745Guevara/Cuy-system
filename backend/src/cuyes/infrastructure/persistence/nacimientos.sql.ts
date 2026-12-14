/**
 * Subconsulta con los nacimientos: `id_granja`, `fecha`, `vivos_m`, `vivos_h`, `muertos` y `total`.
 *
 * Cuenta a todos los nacidos, también a los muertos, como el inventario de la unidad. Los
 * muertos se toman de su mortalidad vigente y no de `partos.muertos`: así entran y salen
 * del balance por igual, incluso en partos antiguos o si la mortalidad se anula. Si la
 * unidad decide contar solo a los vivos, este es el lugar que cambia, junto con la mortalidad.
 */
export const nacimientosSql = `(
  SELECT id_granja, fecha_parto AS fecha, COALESCE(vivos_m,0) AS vivos_m,
         COALESCE(vivos_h,0) AS vivos_h, 0 AS muertos,
         COALESCE(vivos_m,0) + COALESCE(vivos_h,0) AS total
    FROM partos
  UNION ALL
  SELECT id_granja, fecha, 0, 0, cantidad, cantidad
    FROM mortalidad
   WHERE tipo = 'neonatal' AND anulado IS NOT TRUE
)`;
