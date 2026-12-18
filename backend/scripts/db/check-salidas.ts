import { createPgPool } from './pg-pool';

/**
 * Lista (sin modificar nada) las ventas y mortalidades vigentes cuya cantidad es mayor
 * que los animales dados de baja. Son registros por cantidad anteriores al issue #5:
 * hay que anularlos y volver a registrarlos eligiendo los animales.
 */
async function main() {
  const pool = createPgPool();
  try {
    const { rows } = await pool.query(`
      SELECT 'venta' AS tipo, v.id, g.nombre AS granja, v.fecha::text, v.categoria, v.cantidad,
             COUNT(d.id_animal)::int AS con_baja, v.serie || '-' || v.numero AS referencia
        FROM ventas v JOIN granjas g ON g.id = v.id_granja
        LEFT JOIN venta_animales d ON d.id_venta = v.id
       WHERE v.anulado IS NOT TRUE
       GROUP BY v.id, g.nombre HAVING COUNT(d.id_animal) < v.cantidad
      UNION ALL
      SELECT 'mortalidad', m.id, g.nombre, m.fecha::text, m.categoria, m.cantidad,
             COUNT(d.id_animal)::int, m.causa
        FROM mortalidades m JOIN granjas g ON g.id = m.id_granja
        LEFT JOIN mortalidad_animales d ON d.id_mortalidad = m.id
       WHERE m.anulado IS NOT TRUE AND m.tipo IS DISTINCT FROM 'neonatal'
       GROUP BY m.id, g.nombre HAVING COUNT(d.id_animal) < m.cantidad
      ORDER BY 1, 4, 2`);
    if (!rows.length) {
      console.log('Todas las salidas vigentes tienen sus animales dados de baja.');
      return;
    }
    console.table(rows);
    console.log(`${rows.length} registro(s) por revisar.`);
    console.log('Nota: los «Muertos al destete» antiguos ya dieron de baja a las crías; solo les falta el detalle.');
  } finally {
    await pool.end();
  }
}

main().catch((err: Error) => {
  console.error('No se pudo revisar:', err.message);
  process.exit(1);
});
