-- Copia de database/schema.sql tal como quedó tras la parte A del issue #67 (commit 16d661e).
-- Solo la usa normalizacion-bcd.integration.test.ts para probar que una base anterior se migra sin perder datos.
-- No se modifica: es la forma de las bases que ya estaban en uso.

-- Delivery 1 — unified schema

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
  activa BOOLEAN DEFAULT true,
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
  activa BOOLEAN DEFAULT true,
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
  activa BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(id_area, codigo)
);

CREATE TABLE IF NOT EXISTS razas (
  id SERIAL PRIMARY KEY,
  id_especie INTEGER NOT NULL REFERENCES especies(id),
  nombre VARCHAR(100) NOT NULL,
  activa BOOLEAN DEFAULT true,
  UNIQUE(id_especie, nombre)
);

CREATE TABLE IF NOT EXISTS categorias (
  id SERIAL PRIMARY KEY,
  id_especie INTEGER NOT NULL REFERENCES especies(id),
  nombre VARCHAR(100) NOT NULL,
  proposito_area VARCHAR(50),
  activa BOOLEAN DEFAULT true,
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
  id_jaula INTEGER REFERENCES recintos(id),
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

CREATE TABLE IF NOT EXISTS empadres (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  id_macho INTEGER REFERENCES animales(id),
  id_jaula INTEGER REFERENCES recintos(id),
  fecha_empadre DATE NOT NULL,
  peso_antes NUMERIC(10,2),
  peso_despues NUMERIC(10,2),
  cantidad_hembras INTEGER,
  cantidad_prenadas INTEGER,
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
  fecha_parto DATE NOT NULL,
  vivos_m INTEGER DEFAULT 0,
  vivos_h INTEGER DEFAULT 0,
  muertos INTEGER DEFAULT 0,
  peso_m1 NUMERIC(10,2), peso_m2 NUMERIC(10,2), peso_m3 NUMERIC(10,2),
  peso_h1 NUMERIC(10,2), peso_h2 NUMERIC(10,2), peso_h3 NUMERIC(10,2),
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS destetes (
  id SERIAL PRIMARY KEY,
  id_parto INTEGER NOT NULL REFERENCES partos(id) ON DELETE CASCADE,
  fecha_destete DATE NOT NULL,
  destetados_m INTEGER DEFAULT 0,
  destetados_h INTEGER DEFAULT 0,
  muertos INTEGER DEFAULT 0,
  peso_promedio NUMERIC(10,2),
  id_jaula_m INTEGER REFERENCES recintos(id),
  id_jaula_h INTEGER REFERENCES recintos(id),
  peso_m1 NUMERIC(10,2), peso_m2 NUMERIC(10,2), peso_m3 NUMERIC(10,2),
  peso_h1 NUMERIC(10,2), peso_h2 NUMERIC(10,2), peso_h3 NUMERIC(10,2),
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS mortalidad (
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
  id_jaula INTEGER REFERENCES recintos(id),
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
  id_jaula_origen INTEGER REFERENCES recintos(id),
  id_jaula_destino INTEGER REFERENCES recintos(id),
  fecha DATE NOT NULL,
  motivo TEXT,
  excedio_capacidad BOOLEAN DEFAULT false,
  aviso_area BOOLEAN DEFAULT false,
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

CREATE TABLE IF NOT EXISTS tratamientos (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id),
  id_animal INTEGER REFERENCES animales(id),
  id_jaula INTEGER REFERENCES recintos(id),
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

CREATE TABLE IF NOT EXISTS alerta_config (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id) ON DELETE CASCADE,
  tipo VARCHAR(50) NOT NULL,
  dias INTEGER NOT NULL DEFAULT 0,
  activo BOOLEAN DEFAULT true,
  UNIQUE(id_granja, tipo)
);

-- Weight ranges per category, configurable and persisted per farm
CREATE TABLE IF NOT EXISTS peso_rangos (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL REFERENCES granjas(id) ON DELETE CASCADE,
  categoria VARCHAR(50) NOT NULL,
  min INTEGER NOT NULL,
  max INTEGER NOT NULL,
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

CREATE TABLE IF NOT EXISTS ranking_config (
  id SERIAL PRIMARY KEY,
  id_granja INTEGER NOT NULL UNIQUE REFERENCES granjas(id) ON DELETE CASCADE,
  peso_partos NUMERIC(6,2) DEFAULT 20,
  peso_camada NUMERIC(6,2) DEFAULT 25,
  peso_destete NUMERIC(6,2) DEFAULT 20,
  peso_mortalidad NUMERIC(6,2) DEFAULT 15,
  peso_peso_nac NUMERIC(6,2) DEFAULT 10,
  peso_peso_dest NUMERIC(6,2) DEFAULT 10,
  peso_prenez_macho NUMERIC(6,2) DEFAULT 30,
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
DO $$ BEGIN
  ALTER TABLE empadres ADD COLUMN IF NOT EXISTS cantidad_hembras INTEGER;
  ALTER TABLE empadres ADD COLUMN IF NOT EXISTS cantidad_prenadas INTEGER;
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
  ALTER TABLE destetes ADD COLUMN IF NOT EXISTS peso_promedio NUMERIC(10,2);
  ALTER TABLE destetes ADD COLUMN IF NOT EXISTS id_jaula_m INTEGER;
  ALTER TABLE destetes ADD COLUMN IF NOT EXISTS id_jaula_h INTEGER;
  ALTER TABLE mortalidad ADD COLUMN IF NOT EXISTS tipo VARCHAR(20) DEFAULT 'general';
  ALTER TABLE mortalidad ADD COLUMN IF NOT EXISTS observaciones TEXT;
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
  id_jaula INTEGER NOT NULL REFERENCES recintos(id),
  fecha DATE NOT NULL,
  machos_contados INTEGER NOT NULL CHECK (machos_contados >= 0),
  hembras_contadas INTEGER NOT NULL CHECK (hembras_contadas >= 0),
  machos_sistema INTEGER NOT NULL CHECK (machos_sistema >= 0),
  hembras_sistema INTEGER NOT NULL CHECK (hembras_sistema >= 0),
  peso_muestra1 NUMERIC(10,2) CHECK (peso_muestra1 > 0),
  peso_muestra2 NUMERIC(10,2) CHECK (peso_muestra2 > 0),
  peso_muestra3 NUMERIC(10,2) CHECK (peso_muestra3 > 0),
  observaciones TEXT,
  created_by INTEGER REFERENCES usuarios(id),
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_conteos_granja_fecha ON conteos_inventario(id_granja, fecha);

-- Columnas que el código creaba en tiempo de ejecución; se declaran aquí para que este
-- archivo sea la descripción completa del esquema.
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS entidad VARCHAR(80);
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS id_entidad INTEGER;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS id_granja INTEGER;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS antes JSONB;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS despues JSONB;
ALTER TABLE mortalidad ADD COLUMN IF NOT EXISTS anulado BOOLEAN DEFAULT false;
ALTER TABLE mortalidad ADD COLUMN IF NOT EXISTS motivo_anulacion TEXT;
ALTER TABLE ventas ADD COLUMN IF NOT EXISTS anulado BOOLEAN DEFAULT false;
ALTER TABLE ventas ADD COLUMN IF NOT EXISTS motivo_anulacion TEXT;

-- Claves foráneas que faltaban. Se crean NOT VALID (no fallan si existen datos huérfanos
-- antiguos) y luego se intenta validarlas; los registros nuevos siempre se controlan.
-- alertas_descarte.id_referencia no lleva FK: apunta a registros de distinto tipo (empadre o parto).
DO $$ BEGIN
  ALTER TABLE destetes ADD CONSTRAINT destetes_id_jaula_m_fkey
    FOREIGN KEY (id_jaula_m) REFERENCES recintos(id) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE destetes ADD CONSTRAINT destetes_id_jaula_h_fkey
    FOREIGN KEY (id_jaula_h) REFERENCES recintos(id) NOT VALID;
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
  FOREACH c IN ARRAY ARRAY['destetes.destetes_id_jaula_m_fkey', 'destetes.destetes_id_jaula_h_fkey',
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
  id_mortalidad INTEGER NOT NULL REFERENCES mortalidad(id) ON DELETE CASCADE,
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
  FROM mortalidad m JOIN animales a ON a.id = m.id_animal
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
CREATE TABLE IF NOT EXISTS codigo_secuencias (
  id_granja INTEGER NOT NULL REFERENCES granjas(id) ON DELETE CASCADE,
  prefijo VARCHAR(10) NOT NULL,
  ultimo INTEGER NOT NULL,
  PRIMARY KEY (id_granja, prefijo)
);

-- Fecha del resultado de cada hembra en el empadre: preñez, vacía, aborto o murió (issue #31).
ALTER TABLE empadre_hembras ADD COLUMN IF NOT EXISTS fecha_resultado DATE;

-- Plazo de destete de 15 días (issue #11). «editado» marca los plazos que guardó un usuario;
-- solo los que siguen con el 14 de fábrica pasan a 15, así una elección propia no se pisa.
ALTER TABLE alerta_config ADD COLUMN IF NOT EXISTS editado BOOLEAN NOT NULL DEFAULT false;
UPDATE alerta_config SET dias = 15 WHERE tipo = 'destete_pendiente' AND dias = 14 AND editado = false;

-- Normalización, parte A (issue #67): columnas que ningún proceso usaba.
--   animales.destino_descarte: nunca se escribió ni se leyó.
--   ventas.estado: siempre 'registrada'; el estado real es «anulado».
--   partos.updated_at: un parto no se edita, la columna nunca cambiaba.
--   peso_rangos.updated_by: quién cambió los rangos ya queda en audit_log.
ALTER TABLE animales DROP COLUMN IF EXISTS destino_descarte;
ALTER TABLE ventas DROP COLUMN IF EXISTS estado;
ALTER TABLE partos DROP COLUMN IF EXISTS updated_at;
ALTER TABLE peso_rangos DROP COLUMN IF EXISTS updated_by;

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
