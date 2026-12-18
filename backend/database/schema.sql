-- Delivery 1 — unified schema

-- Normalización, parte D (issue #67): una sola convención de nombres.
--   tablas      sustantivo en plural y después su complemento (config_alertas, rangos_peso);
--               las tablas hijas llevan el padre en singular (empadre_hembras, parto_pesos).
--   activo      en todas las tablas con baja lógica.
--   id_recinto  apunta a «recintos»; «jaula» es solo el nombre visible en la granja de cuyes.
--   fecha       es la del propio evento; las demás llevan apellido (fecha_nacimiento, fecha_baja).
--   *_m, *_h    cantidades y referencias de machos y hembras.
--   *_gramos    todo peso de un animal; «ponderacion_*» es la importancia de un criterio.
-- Se ejecuta primero: en una base anterior hay que renombrar antes de los CREATE TABLE IF NOT
-- EXISTS de abajo, que si no crearían tablas vacías con el nombre nuevo.
DO $$
DECLARE r RECORD; c RECORD; esquema TEXT := current_schema();
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('mortalidad', 'mortalidades'),
      ('alerta_config', 'config_alertas'),
      ('ranking_config', 'config_ranking'),
      ('peso_rangos', 'rangos_peso'),
      ('codigo_secuencias', 'secuencias_codigo')) AS t(viejo, nuevo)
  LOOP
    CONTINUE WHEN to_regclass(format('%I.%I', esquema, r.viejo)) IS NULL;
    IF to_regclass(format('%I.%I', esquema, r.nuevo)) IS NOT NULL THEN
      RAISE WARNING 'Existen las tablas % y %: revise cuál tiene los datos; no se renombró ninguna.', r.viejo, r.nuevo;
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE %I RENAME TO %I', r.viejo, r.nuevo);
    FOR c IN SELECT conname::text AS nombre FROM pg_constraint
              WHERE conrelid = format('%I.%I', esquema, r.nuevo)::regclass
                AND starts_with(conname::text, r.viejo || '_') LOOP
      EXECUTE format('ALTER TABLE %I RENAME CONSTRAINT %I TO %I',
                     r.nuevo, c.nombre, r.nuevo || substr(c.nombre, length(r.viejo) + 1));
    END LOOP;
    IF to_regclass(format('%I.%I', esquema, r.viejo || '_id_seq')) IS NOT NULL THEN
      EXECUTE format('ALTER SEQUENCE %I RENAME TO %I', r.viejo || '_id_seq', r.nuevo || '_id_seq');
    END IF;
  END LOOP;

  FOR r IN SELECT * FROM (VALUES
      ('granjas', 'activa', 'activo'),
      ('areas', 'activa', 'activo'),
      ('recintos', 'activa', 'activo'),
      ('razas', 'activa', 'activo'),
      ('categorias', 'activa', 'activo'),
      ('animales', 'id_jaula', 'id_recinto'),
      ('empadres', 'id_jaula', 'id_recinto'),
      ('mortalidades', 'id_jaula', 'id_recinto'),
      ('tratamientos', 'id_jaula', 'id_recinto'),
      ('conteos_inventario', 'id_jaula', 'id_recinto'),
      ('destetes', 'id_jaula_m', 'id_recinto_m'),
      ('destetes', 'id_jaula_h', 'id_recinto_h'),
      ('movimientos', 'id_jaula_origen', 'id_recinto_origen'),
      ('movimientos', 'id_jaula_destino', 'id_recinto_destino'),
      ('empadres', 'fecha_empadre', 'fecha'),
      ('partos', 'fecha_parto', 'fecha'),
      ('destetes', 'fecha_destete', 'fecha'),
      ('conteos_inventario', 'machos_contados', 'contados_m'),
      ('conteos_inventario', 'hembras_contadas', 'contados_h'),
      ('conteos_inventario', 'machos_sistema', 'registrados_m'),
      ('conteos_inventario', 'hembras_sistema', 'registrados_h'),
      ('rangos_peso', 'min', 'min_gramos'),
      ('rangos_peso', 'max', 'max_gramos'),
      ('config_ranking', 'peso_partos', 'ponderacion_partos'),
      ('config_ranking', 'peso_camada', 'ponderacion_camada'),
      ('config_ranking', 'peso_destete', 'ponderacion_destete'),
      ('config_ranking', 'peso_mortalidad', 'ponderacion_mortalidad'),
      ('config_ranking', 'peso_peso_nac', 'ponderacion_peso_nacimiento'),
      ('config_ranking', 'peso_peso_dest', 'ponderacion_peso_destete'),
      ('config_ranking', 'peso_prenez_macho', 'ponderacion_prenez_macho')) AS t(tabla, vieja, nueva)
  LOOP
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM information_schema.columns
                               WHERE table_schema = esquema AND table_name = r.tabla AND column_name = r.vieja);
    EXECUTE format('ALTER TABLE %I RENAME COLUMN %I TO %I', r.tabla, r.vieja, r.nueva);
    FOR c IN SELECT conname::text AS nombre FROM pg_constraint
              WHERE conrelid = format('%I.%I', esquema, r.tabla)::regclass
                AND conname::text IN (r.tabla || '_' || r.vieja || '_fkey', r.tabla || '_' || r.vieja || '_check') LOOP
      EXECUTE format('ALTER TABLE %I RENAME CONSTRAINT %I TO %I',
                     r.tabla, c.nombre, replace(c.nombre, '_' || r.vieja || '_', '_' || r.nueva || '_'));
    END LOOP;
  END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  rol VARCHAR(20) NOT NULL CHECK (rol IN ('superadmin','admin','encargado','supervisor','auxiliar')),
  activo BOOLEAN DEFAULT true,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS especies (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(50) NOT NULL UNIQUE,
  activo BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS granjas (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE,
  id_especie INTEGER NOT NULL REFERENCES especies(id),
  ubicacion VARCHAR(200),
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS usuario_granjas (
  id_usuario INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  id_granja INTEGER NOT NULL REFERENCES granjas(id) ON DELETE CASCADE,
  PRIMARY KEY (id_usuario, id_granja)
);

CREATE TABLE IF NOT EXISTS areas (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id) ON DELETE CASCADE,
  nombre VARCHAR(100) NOT NULL,
  proposito VARCHAR(50) NOT NULL,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(id_granja, nombre)
);

CREATE TABLE IF NOT EXISTS recintos (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id) ON DELETE CASCADE,
  id_area INTEGER REFERENCES areas(id) ON DELETE SET NULL,
  codigo VARCHAR(50) NOT NULL,
  capacidad_maxima INTEGER,
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(id_area, codigo)
);

CREATE TABLE IF NOT EXISTS razas (
  id SERIAL PRIMARY KEY,
  id_especie INTEGER NOT NULL REFERENCES especies(id),
  nombre VARCHAR(100) NOT NULL,
  activo BOOLEAN DEFAULT true,
  UNIQUE(id_especie, nombre)
);

CREATE TABLE IF NOT EXISTS categorias (
  id SERIAL PRIMARY KEY,
  id_especie INTEGER NOT NULL REFERENCES especies(id),
  nombre VARCHAR(100) NOT NULL,
  proposito_area VARCHAR(50),
  activo BOOLEAN DEFAULT true,
  UNIQUE(id_especie, nombre)
);

CREATE TABLE IF NOT EXISTS animales (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  codigo VARCHAR(50) NOT NULL,
  codigo_norm VARCHAR(50) NOT NULL,
  sexo CHAR(1) NOT NULL CHECK (sexo IN ('M','H')),
  id_raza INTEGER REFERENCES razas(id),
  id_categoria INTEGER REFERENCES categorias(id),
  id_recinto INTEGER REFERENCES recintos(id),
  fecha_nacimiento DATE,
  estado VARCHAR(20) DEFAULT 'activo'
    CHECK (estado IN ('activo','baja_muerte','baja_venta','descarte')),
  fecha_baja DATE,
  motivo_baja TEXT,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(id_granja, codigo_norm)
);

CREATE TABLE IF NOT EXISTS animal_particularidades (
  id SERIAL PRIMARY KEY,
  id_animal INTEGER NOT NULL REFERENCES animales(id) ON DELETE CASCADE,
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  texto TEXT NOT NULL,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pesajes (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  id_animal INTEGER NOT NULL REFERENCES animales(id),
  fecha DATE NOT NULL,
  peso_gramos NUMERIC(10,2) NOT NULL CHECK (peso_gramos > 0),
  fuera_rango BOOLEAN DEFAULT false,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- «estado» dice si el macho ya volvió a su jaula. Los pesos del macho antes y después son
-- pesajes suyos: aquí solo se guarda cuáles. Las hembras y las preñadas se cuentan en empadre_hembras.
CREATE TABLE IF NOT EXISTS empadres (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  id_macho INTEGER REFERENCES animales(id),
  id_recinto INTEGER REFERENCES recintos(id),
  fecha DATE NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto','cerrado')),
  id_pesaje_antes INTEGER REFERENCES pesajes(id),
  id_pesaje_despues INTEGER REFERENCES pesajes(id),
  notas TEXT,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS empadre_hembras (
  id_empadre INTEGER NOT NULL REFERENCES empadres(id) ON DELETE CASCADE,
  id_hembra INTEGER NOT NULL REFERENCES animales(id),
  resultado VARCHAR(20) DEFAULT 'abierto'
    CHECK (resultado IN ('abierto','prenez','vacia','aborto','murio')),
  PRIMARY KEY (id_empadre, id_hembra)
);

CREATE TABLE IF NOT EXISTS partos (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  id_hembra INTEGER NOT NULL REFERENCES animales(id),
  id_empadre INTEGER REFERENCES empadres(id),
  fecha DATE NOT NULL,
  vivos_m INTEGER DEFAULT 0,
  vivos_h INTEGER DEFAULT 0,
  muertos INTEGER DEFAULT 0,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Peso al nacer de cada cría de la camada, en el orden en que se pesó dentro de su sexo.
CREATE TABLE IF NOT EXISTS parto_pesos (
  id_parto INTEGER NOT NULL REFERENCES partos(id) ON DELETE CASCADE,
  sexo CHAR(1) NOT NULL CHECK (sexo IN ('M','H')),
  orden INTEGER NOT NULL CHECK (orden > 0),
  peso_gramos NUMERIC(10,2) NOT NULL CHECK (peso_gramos > 0),
  PRIMARY KEY (id_parto, sexo, orden)
);

CREATE TABLE IF NOT EXISTS destetes (
  id SERIAL PRIMARY KEY,
  id_parto INTEGER NOT NULL REFERENCES partos(id) ON DELETE CASCADE,
  fecha DATE NOT NULL,
  destetados_m INTEGER DEFAULT 0,
  destetados_h INTEGER DEFAULT 0,
  muertos INTEGER DEFAULT 0,
  id_recinto_m INTEGER REFERENCES recintos(id),
  id_recinto_h INTEGER REFERENCES recintos(id),
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Peso al destete de cada cría; el promedio de la camada se calcula con estas filas. El sexo «X»
-- es solo de registros antiguos que guardaron un único peso para toda la camada, sin separar crías.
CREATE TABLE IF NOT EXISTS destete_pesos (
  id_destete INTEGER NOT NULL REFERENCES destetes(id) ON DELETE CASCADE,
  sexo CHAR(1) NOT NULL CHECK (sexo IN ('M','H','X')),
  orden INTEGER NOT NULL CHECK (orden > 0),
  peso_gramos NUMERIC(10,2) NOT NULL CHECK (peso_gramos > 0),
  PRIMARY KEY (id_destete, sexo, orden)
);

-- En ventas y mortalidades: «categoria» es la etapa del animal al salir, «clasificacion» su raza
-- (o «descarte») como texto, y en mortalidades «tipo» separa a los nacidos muertos (neonatal) del resto.
CREATE TABLE IF NOT EXISTS mortalidades (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  id_animal INTEGER REFERENCES animales(id),
  fecha DATE NOT NULL,
  clasificacion VARCHAR(50),
  categoria VARCHAR(50),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  causa TEXT,
  tipo VARCHAR(20) DEFAULT 'general',
  observaciones TEXT,
  id_recinto INTEGER REFERENCES recintos(id),
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ventas (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  id_animal INTEGER REFERENCES animales(id),
  fecha DATE NOT NULL,
  clasificacion VARCHAR(50),
  categoria VARCHAR(50),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  comprador VARCHAR(100),
  precio NUMERIC(10,2),
  tipo_comprobante VARCHAR(20),
  serie VARCHAR(10),
  numero VARCHAR(20),
  observaciones TEXT,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  id_usuario INTEGER REFERENCES usuarios(id),
  accion VARCHAR(100) NOT NULL,
  detalle TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Delivery 2/3: movements, weighings, health, alerts, ranking
CREATE TABLE IF NOT EXISTS movimientos (
  id SERIAL PRIMARY KEY,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('relocate','transfer')),
  id_animal INTEGER NOT NULL REFERENCES animales(id),
  id_granja_origen INTEGER REFERENCES granjas(id),
  id_granja_destino INTEGER REFERENCES granjas(id),
  id_recinto_origen INTEGER REFERENCES recintos(id),
  id_recinto_destino INTEGER REFERENCES recintos(id),
  fecha DATE NOT NULL,
  motivo TEXT,
  excedio_capacidad BOOLEAN DEFAULT false,
  aviso_area BOOLEAN DEFAULT false,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tratamientos (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  id_animal INTEGER REFERENCES animales(id),
  id_recinto INTEGER REFERENCES recintos(id),
  id_area INTEGER REFERENCES areas(id),
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('preventivo','curativo')),
  producto VARCHAR(150) NOT NULL,
  dosis VARCHAR(100),
  via VARCHAR(50),
  fecha_inicio DATE NOT NULL,
  duracion_dias INTEGER NOT NULL CHECK (duracion_dias > 0),
  fecha_termino DATE NOT NULL,
  diagnostico TEXT,
  responsable VARCHAR(100),
  estado VARCHAR(20) DEFAULT 'en_curso' CHECK (estado IN ('en_curso','terminado')),
  motivo_cierre TEXT,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS config_alertas (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id) ON DELETE CASCADE,
  tipo VARCHAR(50) NOT NULL,
  dias INTEGER NOT NULL DEFAULT 0,
  activo BOOLEAN DEFAULT true,
  UNIQUE(id_granja, tipo)
);

-- Weight ranges per category, configurable and persisted per farm
CREATE TABLE IF NOT EXISTS rangos_peso (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id) ON DELETE CASCADE,
  categoria VARCHAR(50) NOT NULL,
  min_gramos INTEGER NOT NULL,
  max_gramos INTEGER NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(id_granja, categoria)
);

CREATE TABLE IF NOT EXISTS alertas_descarte (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  tipo VARCHAR(50) NOT NULL,
  id_animal INTEGER,
  id_referencia INTEGER,
  motivo TEXT,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS config_ranking (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL UNIQUE REFERENCES granjas(id) ON DELETE CASCADE,
  ponderacion_partos NUMERIC(6,2) DEFAULT 20,
  ponderacion_camada NUMERIC(6,2) DEFAULT 25,
  ponderacion_destete NUMERIC(6,2) DEFAULT 20,
  ponderacion_mortalidad NUMERIC(6,2) DEFAULT 15,
  ponderacion_peso_nacimiento NUMERIC(6,2) DEFAULT 10,
  ponderacion_peso_destete NUMERIC(6,2) DEFAULT 10,
  ponderacion_prenez_macho NUMERIC(6,2) DEFAULT 30,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_animales_codigo_norm ON animales(codigo_norm);
CREATE INDEX IF NOT EXISTS idx_animales_granja_estado ON animales(id_granja, estado);
CREATE INDEX IF NOT EXISTS idx_movimientos_animal ON movimientos(id_animal);
CREATE INDEX IF NOT EXISTS idx_pesajes_animal ON pesajes(id_animal);
CREATE INDEX IF NOT EXISTS idx_tratamientos_granja ON tratamientos(id_granja, estado);

-- Idempotent columns / FKs for existing DBs
DO $$ BEGIN
  ALTER TABLE animales ADD COLUMN IF NOT EXISTS id_parto_origen INTEGER REFERENCES partos(id);
EXCEPTION WHEN others THEN NULL;
END $$;
ALTER TABLE recintos ADD COLUMN IF NOT EXISTS id_granja INTEGER REFERENCES granjas(id) ON DELETE CASCADE;
UPDATE recintos j SET id_granja = a.id_granja FROM areas a WHERE j.id_area = a.id AND j.id_granja IS NULL;
ALTER TABLE recintos ALTER COLUMN id_granja SET NOT NULL;
ALTER TABLE recintos ALTER COLUMN id_area DROP NOT NULL;
ALTER TABLE recintos DROP CONSTRAINT IF EXISTS recintos_id_area_fkey;
ALTER TABLE recintos ADD CONSTRAINT recintos_id_area_fkey FOREIGN KEY (id_area) REFERENCES areas(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_recintos_granja ON recintos(id_granja);
ALTER TABLE granjas DROP COLUMN IF EXISTS responsable;
ALTER TABLE granjas DROP COLUMN IF EXISTS fecha_inicio;

-- BPMN columns (Crianza/Reproducción/Ventas)
DO $$ BEGIN
  ALTER TABLE destetes ADD COLUMN IF NOT EXISTS id_recinto_m INTEGER;
  ALTER TABLE destetes ADD COLUMN IF NOT EXISTS id_recinto_h INTEGER;
  ALTER TABLE mortalidades ADD COLUMN IF NOT EXISTS tipo VARCHAR(20) DEFAULT 'general';
  ALTER TABLE mortalidades ADD COLUMN IF NOT EXISTS observaciones TEXT;
  ALTER TABLE ventas ADD COLUMN IF NOT EXISTS tipo_comprobante VARCHAR(20);
  ALTER TABLE ventas ADD COLUMN IF NOT EXISTS serie VARCHAR(10);
  ALTER TABLE ventas ADD COLUMN IF NOT EXISTS numero VARCHAR(20);
  ALTER TABLE ventas ADD COLUMN IF NOT EXISTS observaciones TEXT;
EXCEPTION WHEN others THEN NULL;
END $$;

-- Conteo físico de inventario por jaula (CU-06: toma y conciliación de inventario).
-- Guarda lo contado y una foto de lo que el sistema tenía registrado en ese momento;
-- la diferencia y el peso promedio se calculan al consultar (no se almacenan datos derivados).
CREATE TABLE IF NOT EXISTS conteos_inventario (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  id_recinto INTEGER NOT NULL REFERENCES recintos(id),
  fecha DATE NOT NULL,
  contados_m INTEGER NOT NULL CHECK (contados_m >= 0),
  contados_h INTEGER NOT NULL CHECK (contados_h >= 0),
  registrados_m INTEGER NOT NULL CHECK (registrados_m >= 0),
  registrados_h INTEGER NOT NULL CHECK (registrados_h >= 0),
  observaciones TEXT,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_conteos_granja_fecha ON conteos_inventario(id_granja, fecha);

-- Pesos de muestra tomados durante el conteo.
CREATE TABLE IF NOT EXISTS conteo_pesos (
  id_conteo INTEGER NOT NULL REFERENCES conteos_inventario(id) ON DELETE CASCADE,
  orden INTEGER NOT NULL CHECK (orden > 0),
  peso_gramos NUMERIC(10,2) NOT NULL CHECK (peso_gramos > 0),
  PRIMARY KEY (id_conteo, orden)
);

-- Columnas que el código creaba en tiempo de ejecución; se declaran aquí para que este
-- archivo sea la descripción completa del esquema.
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS entidad VARCHAR(80);
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS id_entidad INTEGER;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS id_granja INTEGER;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS antes JSONB;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS despues JSONB;
ALTER TABLE mortalidades ADD COLUMN IF NOT EXISTS anulado BOOLEAN DEFAULT false;
ALTER TABLE mortalidades ADD COLUMN IF NOT EXISTS motivo_anulacion TEXT;
ALTER TABLE ventas ADD COLUMN IF NOT EXISTS anulado BOOLEAN DEFAULT false;
ALTER TABLE ventas ADD COLUMN IF NOT EXISTS motivo_anulacion TEXT;

-- Claves foráneas que faltaban. Se crean NOT VALID (no fallan si existen datos huérfanos
-- antiguos) y luego se intenta validarlas; los registros nuevos siempre se controlan.
-- alertas_descarte.id_referencia no lleva FK: apunta a registros de distinto tipo (empadre o parto).
DO $$ BEGIN
  ALTER TABLE destetes ADD CONSTRAINT destetes_id_recinto_m_fkey
    FOREIGN KEY (id_recinto_m) REFERENCES recintos(id) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE destetes ADD CONSTRAINT destetes_id_recinto_h_fkey
    FOREIGN KEY (id_recinto_h) REFERENCES recintos(id) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE alertas_descarte ADD CONSTRAINT alertas_descarte_id_animal_fkey
    FOREIGN KEY (id_animal) REFERENCES animales(id) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE audit_log ADD CONSTRAINT audit_log_id_granja_fkey
    FOREIGN KEY (id_granja) REFERENCES granjas(id) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$
DECLARE c TEXT;
BEGIN
  FOREACH c IN ARRAY ARRAY['destetes.destetes_id_recinto_m_fkey', 'destetes.destetes_id_recinto_h_fkey',
                           'alertas_descarte.alertas_descarte_id_animal_fkey', 'audit_log.audit_log_id_granja_fkey'] LOOP
    BEGIN
      EXECUTE format('ALTER TABLE %I VALIDATE CONSTRAINT %I', split_part(c, '.', 1), split_part(c, '.', 2));
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE NOTICE 'Constraint % queda sin validar: hay datos antiguos huérfanos', c;
    END;
  END LOOP;
END $$;

-- Ventas: búsqueda del comprobante para impedir su reutilización (CU-03).
CREATE INDEX IF NOT EXISTS idx_ventas_comprobante
  ON ventas (UPPER(TRIM(serie)), UPPER(TRIM(numero)));

-- Animales que salieron en cada venta o mortalidad (issue #5).
-- Guarda la categoría al momento de la salida y cómo estaba el animal antes,
-- para poder devolverlo a la población si el registro se anula.
CREATE TABLE IF NOT EXISTS venta_animales (
  id_venta INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  id_animal INTEGER NOT NULL REFERENCES animales(id),
  id_categoria INTEGER REFERENCES categorias(id),
  estado_previo VARCHAR(20) NOT NULL DEFAULT 'activo',
  fecha_baja_previa DATE,
  motivo_baja_previo TEXT,
  PRIMARY KEY (id_venta, id_animal)
);
CREATE TABLE IF NOT EXISTS mortalidad_animales (
  id_mortalidad INTEGER NOT NULL REFERENCES mortalidades(id) ON DELETE CASCADE,
  id_animal INTEGER NOT NULL REFERENCES animales(id),
  id_categoria INTEGER REFERENCES categorias(id),
  estado_previo VARCHAR(20) NOT NULL DEFAULT 'activo',
  fecha_baja_previa DATE,
  motivo_baja_previo TEXT,
  PRIMARY KEY (id_mortalidad, id_animal)
);
CREATE INDEX IF NOT EXISTS idx_venta_animales_animal ON venta_animales(id_animal);
CREATE INDEX IF NOT EXISTS idx_mortalidad_animales_animal ON mortalidad_animales(id_animal);

-- Registros anteriores con un animal identificado: se completa su detalle.
INSERT INTO venta_animales (id_venta, id_animal, id_categoria, estado_previo)
SELECT v.id, a.id, a.id_categoria,
       CASE WHEN a.motivo_baja = 'Venta de descarte agrupado' THEN 'descarte' ELSE 'activo' END
  FROM ventas v JOIN animales a ON a.id = v.id_animal
 WHERE v.anulado IS NOT TRUE
ON CONFLICT DO NOTHING;
INSERT INTO mortalidad_animales (id_mortalidad, id_animal, id_categoria)
SELECT m.id, a.id, a.id_categoria
  FROM mortalidades m JOIN animales a ON a.id = m.id_animal
 WHERE m.anulado IS NOT TRUE
ON CONFLICT DO NOTHING;

-- Un parto tiene un solo destete (issue #6). Si hay duplicados antiguos no se borra nada:
-- se avisa cuáles son y el índice se crea al volver a migrar después de corregirlos.
DO $$
DECLARE repetidos TEXT;
BEGIN
  SELECT string_agg('#' || id_parto, ', ' ORDER BY id_parto) INTO repetidos
    FROM (SELECT id_parto FROM destetes GROUP BY id_parto HAVING COUNT(*) > 1) d;
  IF repetidos IS NULL THEN
    CREATE UNIQUE INDEX IF NOT EXISTS destetes_id_parto_key ON destetes(id_parto);
  ELSE
    RAISE WARNING 'Partos con más de un destete: %. Corríjalos y vuelva a ejecutar db:migrate.', repetidos;
  END IF;
END $$;

-- Último número de código asignado por granja y prefijo (UM machos, UH hembras; issue #37).
CREATE TABLE IF NOT EXISTS secuencias_codigo (
  id_granja INTEGER NOT NULL REFERENCES granjas(id) ON DELETE CASCADE,
  prefijo VARCHAR(10) NOT NULL,
  ultimo INTEGER NOT NULL,
  PRIMARY KEY (id_granja, prefijo)
);

-- Fecha del resultado de cada hembra en el empadre: preñez, vacía, aborto o murió (issue #31).
ALTER TABLE empadre_hembras ADD COLUMN IF NOT EXISTS fecha_resultado DATE;

-- Plazo de destete de 15 días (issue #11). «editado» marca los plazos que guardó un usuario;
-- solo los que siguen con el 14 de fábrica pasan a 15, así una elección propia no se pisa.
ALTER TABLE config_alertas ADD COLUMN IF NOT EXISTS editado BOOLEAN NOT NULL DEFAULT false;
UPDATE config_alertas SET dias = 15 WHERE tipo = 'destete_pendiente' AND dias = 14 AND editado = false;

-- Normalización, parte A (issue #67): columnas que ningún proceso usaba.
--   animales.destino_descarte: nunca se escribió ni se leyó.
--   ventas.estado: siempre 'registrada'; el estado real es «anulado».
--   partos.updated_at: un parto no se edita, la columna nunca cambiaba.
--   rangos_peso.updated_by: quién cambió los rangos ya queda en audit_log.
ALTER TABLE animales DROP COLUMN IF EXISTS destino_descarte;
ALTER TABLE ventas DROP COLUMN IF EXISTS estado;
ALTER TABLE partos DROP COLUMN IF EXISTS updated_at;
ALTER TABLE rangos_peso DROP COLUMN IF EXISTS updated_by;

-- Las tablas puente usan la pareja como clave primaria: el «id» propio no lo usaba nadie
-- y la pareja ya era única.
DO $$
DECLARE t TEXT; cols TEXT;
BEGIN
  FOR t, cols IN VALUES ('usuario_granjas', 'id_usuario, id_granja'), ('empadre_hembras', 'id_empadre, id_hembra') LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = t AND column_name = 'id') THEN
      EXECUTE format('ALTER TABLE %I DROP COLUMN id', t);
      EXECUTE format('ALTER TABLE %I ADD PRIMARY KEY (%s)', t, cols);
      EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', t, t || '_' || replace(cols, ', ', '_') || '_key');
    END IF;
  END LOOP;
END $$;

-- Normalización, partes B y C (issue #67): datos derivados y grupos repetidos.
-- Cada bloque se ejecuta una sola vez, mientras existan las columnas antiguas: pasa los datos a su
-- lugar y después las quita. Lo que no se puede volver a calcular queda en audit_log (acción «migrar»).

-- Empadre cerrado: era el texto « [cerrado]» al final de las notas.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = current_schema() AND table_name = 'empadres' AND column_name = 'estado') THEN
    ALTER TABLE empadres ADD COLUMN estado VARCHAR(20) NOT NULL DEFAULT 'abierto'
      CHECK (estado IN ('abierto','cerrado'));
    UPDATE empadres
       SET estado = 'cerrado', notas = NULLIF(regexp_replace(notas, '( \[cerrado\])+$', ''), '')
     WHERE notas ~ ' \[cerrado\]$';
  END IF;
END $$;

-- Pesos del macho en el empadre: pasan a ser solo pesajes. Se enlaza el que el sistema ya había
-- copiado a su historial; si no existe (registros antiguos) se crea.
ALTER TABLE empadres ADD COLUMN IF NOT EXISTS id_pesaje_antes INTEGER REFERENCES pesajes(id);
ALTER TABLE empadres ADD COLUMN IF NOT EXISTS id_pesaje_despues INTEGER REFERENCES pesajes(id);
DO $$
DECLARE e RECORD; id_peso INTEGER; cierre DATE;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'empadres' AND column_name = 'peso_antes') THEN
    FOR e IN EXECUTE 'SELECT id, id_granja, id_macho, fecha, peso_antes, peso_despues, created_by, created_at
                        FROM empadres WHERE id_macho IS NOT NULL AND (peso_antes > 0 OR peso_despues > 0)
                       ORDER BY id' LOOP
      IF e.peso_antes > 0 THEN
        SELECT p.id INTO id_peso FROM pesajes p
         WHERE p.id_animal = e.id_macho AND p.peso_gramos = e.peso_antes AND p.fecha = e.fecha
           AND NOT EXISTS (SELECT 1 FROM empadres x WHERE p.id IN (x.id_pesaje_antes, x.id_pesaje_despues))
         ORDER BY (p.created_at = e.created_at) DESC NULLS LAST, p.id LIMIT 1;
        IF id_peso IS NULL THEN
          INSERT INTO pesajes (id_granja, id_animal, fecha, peso_gramos, created_by, created_at)
          VALUES (e.id_granja, e.id_macho, e.fecha, e.peso_antes, e.created_by, e.created_at)
          RETURNING id INTO id_peso;
        END IF;
        UPDATE empadres SET id_pesaje_antes = id_peso WHERE id = e.id;
      END IF;
      IF e.peso_despues > 0 THEN
        -- El peso de después se tomó al cerrar (fecha del retorno del macho) o al registrar el empadre.
        SELECT m.fecha INTO cierre FROM movimientos m
         WHERE m.id_animal = e.id_macho AND m.motivo = 'Retorno macho tras empadre #' || e.id
         ORDER BY m.id DESC LIMIT 1;
        SELECT p.id INTO id_peso FROM pesajes p
         WHERE p.id_animal = e.id_macho AND p.peso_gramos = e.peso_despues
           AND (p.fecha = COALESCE(cierre, e.fecha) OR p.created_at = e.created_at)
           AND NOT EXISTS (SELECT 1 FROM empadres x WHERE p.id IN (x.id_pesaje_antes, x.id_pesaje_despues))
         ORDER BY (p.fecha = cierre) DESC NULLS LAST, (p.created_at = e.created_at) DESC NULLS LAST, p.id LIMIT 1;
        IF id_peso IS NULL THEN
          INSERT INTO pesajes (id_granja, id_animal, fecha, peso_gramos, created_by, created_at)
          VALUES (e.id_granja, e.id_macho, COALESCE(cierre, e.fecha), e.peso_despues, e.created_by, e.created_at)
          RETURNING id INTO id_peso;
        END IF;
        UPDATE empadres SET id_pesaje_despues = id_peso WHERE id = e.id;
      END IF;
    END LOOP;

    -- Un empadre sin macho no tiene a quién asignarle el peso.
    EXECUTE $q$
      INSERT INTO audit_log (accion, entidad, id_granja, antes, detalle)
      SELECT 'migrar', 'empadre', id_granja,
             jsonb_agg(jsonb_build_object('id', id, 'peso_antes', peso_antes, 'peso_despues', peso_despues) ORDER BY id),
             'Normalización (#67): pesos de empadres sin macho registrado'
        FROM empadres
       WHERE id_macho IS NULL AND (peso_antes IS NOT NULL OR peso_despues IS NOT NULL)
       GROUP BY id_granja $q$;
    ALTER TABLE empadres DROP COLUMN peso_antes, DROP COLUMN IF EXISTS peso_despues;
  END IF;
END $$;

-- Hembras y preñadas del empadre: se cuentan en empadre_hembras. Las cifras escritas a mano que no
-- coinciden con el resultado de cada hembra se conservan en la auditoría.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'empadres'
                AND column_name IN ('cantidad_hembras', 'cantidad_prenadas')) THEN
    ALTER TABLE empadres ADD COLUMN IF NOT EXISTS cantidad_hembras INTEGER;
    ALTER TABLE empadres ADD COLUMN IF NOT EXISTS cantidad_prenadas INTEGER;
    EXECUTE $q$
      INSERT INTO audit_log (accion, entidad, id_granja, antes, detalle)
      SELECT 'migrar', 'empadre', e.id_granja,
             jsonb_agg(jsonb_build_object('id', e.id, 'cantidad_hembras', e.cantidad_hembras,
                                          'cantidad_prenadas', e.cantidad_prenadas) ORDER BY e.id),
             'Normalización (#67): hembras y preñadas escritas a mano que no coinciden con el resultado de cada hembra'
        FROM empadres e
        CROSS JOIN LATERAL (SELECT COUNT(*) AS hembras, COUNT(*) FILTER (WHERE resultado = 'prenez') AS prenadas
                              FROM empadre_hembras WHERE id_empadre = e.id) h
       WHERE e.cantidad_hembras <> h.hembras OR e.cantidad_prenadas <> h.prenadas
       GROUP BY e.id_granja $q$;
    ALTER TABLE empadres DROP COLUMN cantidad_hembras, DROP COLUMN cantidad_prenadas;
  END IF;
END $$;

-- Pesos de las crías al nacer: de seis columnas a una fila por cría.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'partos' AND column_name = 'peso_m1') THEN
    EXECUTE $q$
      INSERT INTO parto_pesos (id_parto, sexo, orden, peso_gramos)
      SELECT p.id, v.sexo, v.orden, v.peso
        FROM partos p
        CROSS JOIN LATERAL (VALUES ('M', 1, p.peso_m1), ('M', 2, p.peso_m2), ('M', 3, p.peso_m3),
                                   ('H', 1, p.peso_h1), ('H', 2, p.peso_h2), ('H', 3, p.peso_h3)) AS v(sexo, orden, peso)
       WHERE v.peso > 0
      ON CONFLICT DO NOTHING $q$;
    ALTER TABLE partos DROP COLUMN peso_m1, DROP COLUMN peso_m2, DROP COLUMN peso_m3,
                       DROP COLUMN peso_h1, DROP COLUMN peso_h2, DROP COLUMN peso_h3;
  END IF;
END $$;

-- Pesos de las crías al destete, y su promedio, que ahora se calcula.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'destetes' AND column_name = 'peso_m1') THEN
    ALTER TABLE destetes ADD COLUMN IF NOT EXISTS peso_promedio NUMERIC(10,2);
    EXECUTE $q$
      INSERT INTO destete_pesos (id_destete, sexo, orden, peso_gramos)
      SELECT d.id, v.sexo, v.orden, v.peso
        FROM destetes d
        CROSS JOIN LATERAL (VALUES ('M', 1, d.peso_m1), ('M', 2, d.peso_m2), ('M', 3, d.peso_m3),
                                   ('H', 1, d.peso_h1), ('H', 2, d.peso_h2), ('H', 3, d.peso_h3)) AS v(sexo, orden, peso)
       WHERE v.peso > 0
      ON CONFLICT DO NOTHING $q$;
    -- Las columnas solo admitían tres crías por sexo, pero el promedio contaba a todas: las demás
    -- están en los pesajes que se guardaron junto con el destete (misma transacción, misma hora).
    INSERT INTO destete_pesos (id_destete, sexo, orden, peso_gramos)
    SELECT c.id_destete, c.sexo, c.orden, c.peso_gramos
      FROM (SELECT d.id AS id_destete, a.sexo, p.peso_gramos,
                   ROW_NUMBER() OVER (PARTITION BY d.id, a.sexo ORDER BY a.id) AS orden
              FROM destetes d
              JOIN animales a ON a.id_parto_origen = d.id_parto
              JOIN pesajes p ON p.id_animal = a.id AND p.fecha = d.fecha AND p.created_at = d.created_at) c
     WHERE c.orden > 3
    ON CONFLICT DO NOTHING;
    -- Registros antiguos con un único peso para toda la camada.
    EXECUTE $q$
      INSERT INTO destete_pesos (id_destete, sexo, orden, peso_gramos)
      SELECT d.id, 'X', 1, d.peso_promedio
        FROM destetes d
       WHERE d.peso_promedio > 0 AND NOT EXISTS (SELECT 1 FROM destete_pesos w WHERE w.id_destete = d.id) $q$;
    EXECUTE $q$
      INSERT INTO audit_log (accion, entidad, id_granja, antes, detalle)
      SELECT 'migrar', 'destete', p.id_granja,
             jsonb_agg(jsonb_build_object('id', d.id, 'peso_promedio', d.peso_promedio) ORDER BY d.id),
             'Normalización (#67): promedios de destete escritos a mano que no coinciden con los pesos de las crías'
        FROM destetes d
        JOIN partos p ON p.id = d.id_parto
       WHERE d.peso_promedio IS NOT NULL
         AND d.peso_promedio IS DISTINCT FROM (SELECT ROUND(AVG(w.peso_gramos), 2) FROM destete_pesos w WHERE w.id_destete = d.id)
       GROUP BY p.id_granja $q$;
    ALTER TABLE destetes DROP COLUMN peso_promedio,
                         DROP COLUMN peso_m1, DROP COLUMN peso_m2, DROP COLUMN peso_m3,
                         DROP COLUMN peso_h1, DROP COLUMN peso_h2, DROP COLUMN peso_h3;
  END IF;
END $$;

-- Pesos de muestra del conteo de inventario.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'conteos_inventario' AND column_name = 'peso_muestra1') THEN
    EXECUTE $q$
      INSERT INTO conteo_pesos (id_conteo, orden, peso_gramos)
      SELECT c.id, v.orden, v.peso
        FROM conteos_inventario c
        CROSS JOIN LATERAL (VALUES (1, c.peso_muestra1), (2, c.peso_muestra2), (3, c.peso_muestra3)) AS v(orden, peso)
       WHERE v.peso > 0
      ON CONFLICT DO NOTHING $q$;
    ALTER TABLE conteos_inventario DROP COLUMN peso_muestra1, DROP COLUMN peso_muestra2, DROP COLUMN peso_muestra3;
  END IF;
END $$;
