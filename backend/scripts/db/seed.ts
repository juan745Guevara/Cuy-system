import bcrypt from 'bcryptjs';
import { createPgPool } from './pg-pool';

/*
 *   npm run db:seed                  carga o actualiza los datos iniciales
 *   npm run db:seed -- --si-vacia    solo si la base no tiene usuarios (arranque con Docker)
 *
 * SEED_PASSWORD define la contraseña inicial de los tres usuarios (por defecto Admin123!).
 */
const soloSiVacia = process.argv.includes('--si-vacia');
const PASSWORD = process.env.SEED_PASSWORD || 'Admin123!';

async function seed() {
  const pool = createPgPool();
  if (soloSiVacia) {
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM usuarios');
    if (rows[0].n > 0) {
      console.log('Seed omitido: la base ya tiene datos.');
      await pool.end();
      return;
    }
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const hash = await bcrypt.hash(PASSWORD, 10);

    const { rows: users } = await client.query(
      `INSERT INTO usuarios (nombre, email, password_hash, rol)
       VALUES
         ('Super Admin', 'superadmin@unas.edu.pe', $1, 'superadmin'),
         ('Admin Granja', 'admin@unas.edu.pe', $1, 'admin'),
         ('Encargado Cuyes', 'encargado@unas.edu.pe', $1, 'encargado')
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
       RETURNING id, email, rol`,
      [hash],
    );

    const { rows: esp } = await client.query(
      `INSERT INTO especies (nombre) VALUES ('cuyes')
       ON CONFLICT (nombre) DO UPDATE SET nombre = EXCLUDED.nombre
       RETURNING id`,
    );
    const idEspecie = esp[0].id;

    const razas = [
      'Perú',
      'Andina',
      'Mantaro',
      'Inti',
      'Tipo 2',
      'Tipo 3',
      'Tipo 4',
      'Línea criolla negra',
    ];
    for (const nombre of razas) {
      await client.query(
        `INSERT INTO razas (id_especie, nombre) VALUES ($1, $2)
         ON CONFLICT (id_especie, nombre) DO NOTHING`,
        [idEspecie, nombre],
      );
    }

    const cats = [
      ['gazapo', 'gestacion_maternidad'],
      ['recria', 'recria_hembras'],
      ['reemplazo', 'recria_hembras'],
      ['reproductora', 'empadre'],
      ['reproductor', 'reproductores_machos'],
      ['descarte', 'engorde_descarte'],
    ];
    for (const [nombre, proposito] of cats) {
      await client.query(
        `INSERT INTO categorias (id_especie, nombre, proposito_area)
         VALUES ($1, $2, $3)
         ON CONFLICT (id_especie, nombre) DO UPDATE SET proposito_area = EXCLUDED.proposito_area`,
        [idEspecie, nombre, proposito],
      );
    }

    const { rows: granjas } = await client.query(
      `INSERT INTO granjas (nombre, id_especie, ubicacion)
       VALUES ('Granja Cuyes 1', $1, 'UNAS - Facultad de Zootecnia')
       ON CONFLICT (nombre) DO UPDATE SET ubicacion = EXCLUDED.ubicacion
       RETURNING id`,
      [idEspecie],
    );
    const farmId = granjas[0].id;

    const admin = users.find((u: { rol: string }) => u.rol === 'admin');
    const encargado = users.find((u: { rol: string }) => u.rol === 'encargado');
    for (const u of [admin, encargado].filter(Boolean)) {
      await client.query(
        `INSERT INTO usuario_granjas (id_usuario, id_granja) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [u.id, farmId],
      );
    }

    const areasSeed = [
      ['Empadre', 'empadre'],
      ['Maternidad', 'gestacion_maternidad'],
      ['Recría hembras', 'recria_hembras'],
      ['Recría machos', 'recria_machos'],
      ['Machos', 'reproductores_machos'],
      ['Engorde', 'engorde_descarte'],
      ['Cuarentena', 'cuarentena'],
    ];
    for (const [nombre, proposito] of areasSeed) {
      await client.query(
        `INSERT INTO areas (id_granja, nombre, proposito)
         VALUES ($1, $2, $3)
         ON CONFLICT (id_granja, nombre) DO NOTHING`,
        [farmId, nombre, proposito],
      );
    }

    await client.query('COMMIT');
    console.log('Seed OK');
    const clave = process.env.SEED_PASSWORD ? '(SEED_PASSWORD)' : PASSWORD;
    console.log(`Usuarios: superadmin@unas.edu.pe / ${clave}`);
    console.log(`          admin@unas.edu.pe / ${clave}`);
    console.log(`          encargado@unas.edu.pe / ${clave}`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err: Error) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
