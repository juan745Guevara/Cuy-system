# Entregable 2 — Unidad II: Diseño de Datos

**Título:** Estrategia de Persistencia y Estructuras de Datos

**Objetivo:** Diseñar la estrategia de persistencia y las estructuras de datos de Cuy-System, seleccionando el modelo más adecuado al dominio del laboratorio de crianza de cuyes, dimensionando el almacenamiento y gestionando el ciclo de vida de los datos.

**Institución:** UNIVERSIDAD NACIONAL AGRARIA DE LA SELVA — FACULTAD DE INGENIERÍA EN INFORMÁTICA Y SISTEMAS
**Entorno de aplicación:** Laboratorio de crianza de cuyes — Facultad de Zootecnia (UNAS)

**Autores:**
- Dávila Isidro, Cristopher Leandro
- Guevara Cuchilla, Juan Alfredo
- Díaz Guzmán, Nicole Geraldine
- Vasquez Serafin, Nicol Angely
- Lopez Gonzales, Lourdes Xiomara

**Docente:** Acevedo Aliaga, Alberto Lucio · **Fecha:** Noviembre de 2026

> Nota de edición: este archivo es la fuente de la sección 4 del documento final. Mantener los nueve títulos `## N.`; el script de ensamblaje los reordena. El diccionario (sección 6) se regenera con `node tools/diccionario.mjs`.

---

## 1. Estrategia de persistencia

### 1.1. Tipo de almacenamiento elegido

Cuy-System guarda toda su información en una **base de datos relacional PostgreSQL**. Es el único almacén del sistema: no se usan archivos, servicios en la nube ni una segunda base de datos. Los reportes en Excel no se almacenan; se generan en el momento a partir de la base de datos y se entregan al usuario como descarga.

| Decisión | Elección | Motivo principal |
|------------------|----------------------|--------------------------------------------|
| Modelo de datos | Relacional (SQL) | Los datos del criadero están fuertemente relacionados: un parto depende de una madre y de un empadre; una venta da de baja a un animal que ocupa una jaula. |
| Motor | PostgreSQL | Transacciones ACID, restricciones de integridad (`FOREIGN KEY`, `CHECK`, `UNIQUE`), soporte de JSON (`JSONB`) y licencia libre. |
| Acceso desde la aplicación | Prisma ORM + SQL parametrizado (`pg`) | Prisma para operaciones simples con tipos verificados; SQL para consultas de agregación (inventario, reportes) y operaciones de varias tablas. |
| Instancias | Una base de datos para todas las granjas | El volumen es pequeño (ver *Dimensionamiento*) y el aislamiento se resuelve con la columna `id_granja`. |

### 1.2. Organización lógica de los datos

Las 31 tablas se agrupan igual que los módulos del backend, de modo que cada módulo es dueño de sus datos:

- **Seguridad y estructura** (`platform`): usuarios, granjas, áreas, jaulas (`recintos`) y los catálogos de especies, razas y categorías.
- **Animal y reproducción** (`platform` y `cuyes`): la ficha del animal y los eventos reproductivos (empadres, partos y destetes, con el peso de cada cría).
- **Eventos y salidas**: pesajes, tratamientos, movimientos, mortalidad, ventas y conteos de inventario.
- **Configuración y auditoría**: plazos de alertas, rangos de peso, ponderaciones del ranking, numeración de códigos y la bitácora de auditoría.

Todas las tablas operativas llevan la columna `id_granja`. El backend filtra cada consulta por la granja activa del usuario (cabecera `x-farm-id`), así que varias granjas comparten la misma base sin ver los datos de las demás.

### 1.3. Gestión del esquema

El esquema se define en un único archivo SQL (`backend/database/schema.sql`) escrito de forma **idempotente**: usa `CREATE TABLE IF NOT EXISTS` y `ADD COLUMN IF NOT EXISTS`, por lo que puede ejecutarse varias veces sin error. Así, instalar el sistema o actualizarlo a una versión nueva es el mismo comando (`npm run db:migrate`). Cuando una versión cambia la forma de una tabla, el mismo archivo renombra las tablas y columnas antiguas, traslada sus datos a la estructura nueva y solo después retira las columnas reemplazadas; todo ocurre en una transacción, de modo que, si algo falla, la base queda como estaba. El archivo `schema.prisma` refleja ese esquema para que el código acceda a las tablas con tipos verificados, y `npm run db:seed` carga los datos iniciales (usuarios base, la especie *cuyes*, sus razas y categorías). La aplicación no modifica el esquema mientras funciona: toda estructura (tablas, columnas, índices y claves foráneas) se declara únicamente en ese archivo.

## 2. Ciclo de vida de los datos

### 2.1. Flujo general

Todo dato del sistema recorre el mismo camino: se captura en un formulario, se valida en tres capas, se guarda dentro de una transacción junto con su registro de auditoría, se consulta en pantallas y reportes y, si deja de ser válido, se anula o desactiva en lugar de borrarse.

```plantuml {caption="Ciclo de vida de un dato en Cuy-System"}
@startuml
skinparam dpi 150
skinparam shadowing false
skinparam defaultFontSize 11
skinparam ActivityBackgroundColor White
skinparam ActivityBorderColor #1B3A8C
skinparam ArrowColor #0F2557

start
:Captura en campo\n(formulario web en celular, tableta o PC);
:Validación en tres capas\n1. formulario  2. API (reglas de negocio)\n3. base de datos (CHECK, FK, UNIQUE);
if (¿Datos válidos?) then (no)
  :Mensaje que indica el campo a corregir;
  stop
else (sí)
endif
:Transacción ACID\n(evento + cambios derivados);
:Registro en audit_log\n(autor, fecha, antes y después);
:Consulta\n(panel, inventario, ficha 360°, reportes .xlsx);
if (¿Cambio posterior?) then (corrección)
  :Edición con nuevo registro de auditoría;
elseif (¿Registro erróneo?) then (sí)
  :Anulación con motivo\n(ventas y mortalidad);
else (deja de usarse)
  :Desactivación lógica\n(activo = false);
endif
:El historial se conserva;
stop
@enduml
```

### 2.2. Creación

Un registro se crea de dos formas:

- **Alta directa:** el usuario registra un dato independiente, por ejemplo una jaula, un área o un animal comprado.
- **Alta derivada:** un evento crea o cambia otros registros en la misma transacción. Al registrar un **parto** se crea el parto y, por cada cría, un animal nuevo con `id_parto_origen` apuntando a ese parto (así queda su genealogía). Un **destete** ubica a las crías en sus jaulas de recría. Una **venta** o una **mortalidad** cambian el estado del animal. Si cualquier paso falla, la transacción se revierte completa y no quedan datos a medias.

### 2.3. Lectura

Las consultas siempre se limitan a la granja activa. Los mismos datos alimentan el panel de indicadores, el inventario (por área, por categoría y resumen mensual), la ficha 360° del animal con su pedigrí, la búsqueda global y los reportes en Excel. Ninguna cifra se guarda precalculada: el inventario se obtiene contando los animales activos y sumando los eventos del periodo, por lo que todas las pantallas muestran siempre el mismo número.

### 2.4. Actualización

Las ediciones guardan en la bitácora el estado anterior y el nuevo del registro. El cambio más importante es el **estado del animal**, que sigue el ciclo mostrado en la figura: todo animal nace o ingresa como `activo` y sale de la población por una de tres vías, registrando `fecha_baja` y el motivo.

```plantuml {caption="Estados de un animal en la base de datos"}
@startuml
skinparam dpi 150
skinparam shadowing false
skinparam defaultFontSize 11
skinparam state {
  BackgroundColor White
  BorderColor #1B3A8C
  ArrowColor #0F2557
}
left to right direction
[*] --> activo : parto (cría)\no alta manual
activo --> activo : pesaje, tratamiento,\nmovimiento, empadre
activo --> baja_muerte : mortalidad
activo --> baja_venta : venta
activo --> descarte : marcado desde el ranking\n(fin de vida productiva)
descarte --> baja_venta : venta de descartes
baja_muerte --> [*]
baja_venta --> [*]
@enduml
```

### 2.5. Eliminación

Ningún dato de negocio se borra físicamente; así se conserva la trazabilidad que pide el laboratorio.

- **Desactivación** (`activo` = falso): usuarios, granjas, áreas, jaulas, razas y categorías. El registro deja de aparecer en las listas, pero su historial sigue intacto y puede reactivarse.
- **Anulación** (`anulado` = verdadero más `motivo_anulacion`): ventas y mortalidad. El registro deja de contar en el inventario, pero queda visible como anulado.
- **Única eliminación física:** la tabla puente `usuario_granjas`, que se reemplaza al reasignar las granjas de un usuario. Solo guarda permisos, y el cambio queda registrado en la auditoría.

### 2.6. Operaciones por entidad y rol

C = crear, R = leer, U = actualizar, D = desactivar o anular. Los cuatro roles operativos (admin, encargado, supervisor y auxiliar) leen los datos de sus granjas, salvo las excepciones indicadas; el superadmin no entra a la operación de las granjas. La tabla coincide con `backend/src/shared/auth/permisos.ts`, y la matriz completa por pantalla está en la sección 6.

| Entidad | C | R | U | D | Quién escribe |
|--------------------|----|----|----|----------|----------------------------------------|
| usuarios | ✓ | ✓ | ✓ | lógico | superadmin, admin (solo las cuentas que administra) |
| granjas | ✓ | ✓ | ✓ | lógico | superadmin |
| áreas y jaulas | ✓ | ✓ | ✓ | lógico | admin |
| razas y categorías | ✓ | ✓ | — | lógico | admin |
| animales | ✓ | ✓ | ✓ | por estado | admin, encargado |
| empadres, partos, destetes | ✓ | ✓ | ✓ | — | admin, encargado |
| pesajes, tratamientos | ✓ | ✓ | ✓ | — | admin, encargado, auxiliar |
| movimientos | ✓ | ✓ | — | — | traslados entre jaulas: admin, encargado, auxiliar; entre granjas: admin, encargado, supervisor |
| mortalidad, ventas | ✓ | ✓ | — | anulación | registran: admin, encargado; anula: admin. Las ventas no las lee el auxiliar |
| conteos de inventario | ✓ | ✓ | — | — | admin, encargado |
| configuración (alertas, rangos, ranking) | ✓ | ✓ | ✓ | — | admin |
| audit_log | ✓ | ✓ | — | — | solo el sistema; lo consulta el admin |

## 3. Modelo entidad-relación

### 3.1. Diagrama entidad-relación

El modelo físico tiene **31 tablas**. Para que sea legible se presenta en cuatro vistas que coinciden con la organización lógica descrita en la estrategia de persistencia. En cada vista, las tablas de otras vistas aparecen reducidas a su clave. Por claridad se omiten las columnas de control (`created_by`, `created_at`, `updated_at`) y la relación de cada tabla operativa con `granjas` mediante `id_granja`; todas figuran en el diccionario de datos. Notación: `||` uno, `o|` cero o uno, `o{` cero o muchos.

```plantuml {caption="MER — Seguridad y estructura"}
@startuml
hide circle
hide methods
skinparam dpi 150
skinparam shadowing false
skinparam defaultFontSize 11
skinparam linetype ortho
skinparam class {
  BackgroundColor White
  BorderColor #1B3A8C
  ArrowColor #0F2557
  HeaderBackgroundColor #E8EEF8
}

entity usuarios {
  * id : SERIAL <<PK>>
  --
  * nombre : VARCHAR(100)
  * email : VARCHAR(150) <<UQ>>
  * password_hash : VARCHAR(255)
  * rol : VARCHAR(20)
  activo : BOOLEAN
  created_by : INT <<FK>>
}
entity usuario_granjas {
  * id_usuario : INT <<PK, FK>>
  * id_granja : INT <<PK, FK>>
}
entity especies {
  * id : SERIAL <<PK>>
  --
  * nombre : VARCHAR(50) <<UQ>>
  activo : BOOLEAN
}
entity granjas {
  * id : SERIAL <<PK>>
  --
  * nombre : VARCHAR(100) <<UQ>>
  * id_especie : INT <<FK>>
  ubicacion : VARCHAR(200)
  activo : BOOLEAN
}
entity areas {
  * id : SERIAL <<PK>>
  --
  * id_granja : INT <<FK>>
  * nombre : VARCHAR(100)
  * proposito : VARCHAR(50)
  activo : BOOLEAN
}
entity recintos {
  * id : SERIAL <<PK>>
  --
  * id_granja : INT <<FK>>
  id_area : INT <<FK>>
  * codigo : VARCHAR(50)
  capacidad_maxima : INT
  activo : BOOLEAN
}
entity razas {
  * id : SERIAL <<PK>>
  --
  * id_especie : INT <<FK>>
  * nombre : VARCHAR(100)
  activo : BOOLEAN
}
entity categorias {
  * id : SERIAL <<PK>>
  --
  * id_especie : INT <<FK>>
  * nombre : VARCHAR(100)
  proposito_area : VARCHAR(50)
  activo : BOOLEAN
}

usuarios ||--o{ usuario_granjas
granjas ||--o{ usuario_granjas
usuarios |o--o{ usuarios : crea
especies ||--o{ granjas
especies ||--o{ razas
especies ||--o{ categorias
granjas ||--o{ areas
granjas ||--o{ recintos
areas |o--o{ recintos
@enduml
```

```plantuml {caption="MER — Animal y reproducción"}
@startuml
hide circle
hide methods
skinparam dpi 150
skinparam shadowing false
skinparam defaultFontSize 11
skinparam linetype ortho
skinparam class {
  BackgroundColor White
  BorderColor #1B3A8C
  ArrowColor #0F2557
  HeaderBackgroundColor #E8EEF8
}

entity razas {
  * id : SERIAL <<PK>>
}
entity categorias {
  * id : SERIAL <<PK>>
}
entity recintos {
  * id : SERIAL <<PK>>
}
entity animales {
  * id : SERIAL <<PK>>
  --
  * id_granja : INT <<FK>>
  * codigo : VARCHAR(50)
  * codigo_norm : VARCHAR(50)
  * sexo : CHAR(1)
  id_raza : INT <<FK>>
  id_categoria : INT <<FK>>
  id_recinto : INT <<FK>>
  fecha_nacimiento : DATE
  estado : VARCHAR(20)
  fecha_baja : DATE
  motivo_baja : TEXT
  id_parto_origen : INT <<FK>>
}
entity animal_particularidades {
  * id : SERIAL <<PK>>
  --
  * id_animal : INT <<FK>>
  * fecha : DATE
  * texto : TEXT
}
entity empadres {
  * id : SERIAL <<PK>>
  --
  * id_granja : INT <<FK>>
  id_macho : INT <<FK>>
  id_recinto : INT <<FK>>
  * fecha : DATE
  * estado : VARCHAR(20)
  id_pesaje_antes : INT <<FK>>
  id_pesaje_despues : INT <<FK>>
  notas : TEXT
}
entity pesajes {
  * id : SERIAL <<PK>>
}
entity empadre_hembras {
  * id_empadre : INT <<PK, FK>>
  * id_hembra : INT <<PK, FK>>
  --
  resultado : VARCHAR(20)
  fecha_resultado : DATE
}
entity partos {
  * id : SERIAL <<PK>>
  --
  * id_granja : INT <<FK>>
  * id_hembra : INT <<FK>>
  id_empadre : INT <<FK>>
  * fecha : DATE
  vivos_m, vivos_h, muertos : INT
}
entity parto_pesos {
  * id_parto : INT <<PK, FK>>
  * sexo : CHAR(1) <<PK>>
  * orden : INT <<PK>>
  --
  * peso_gramos : NUMERIC(10,2)
}
entity destetes {
  * id : SERIAL <<PK>>
  --
  * id_parto : INT <<FK>>
  * fecha : DATE
  destetados_m, destetados_h, muertos : INT
  id_recinto_m, id_recinto_h : INT <<FK>>
}
entity destete_pesos {
  * id_destete : INT <<PK, FK>>
  * sexo : CHAR(1) <<PK>>
  * orden : INT <<PK>>
  --
  * peso_gramos : NUMERIC(10,2)
}

razas |o--o{ animales
categorias |o--o{ animales
recintos |o--o{ animales : aloja
animales ||--o{ animal_particularidades
animales |o--o{ empadres : macho
recintos |o--o{ empadres
pesajes |o--o| empadres : peso del macho\nantes / después
empadres ||--|{ empadre_hembras
animales ||--o{ empadre_hembras : hembra
animales ||--o{ partos : madre
empadres |o--o{ partos
partos |o--o{ animales : crías
partos ||--o{ parto_pesos
partos ||--o| destetes
destetes ||--o{ destete_pesos
recintos |o--o{ destetes : recría
@enduml
```

```plantuml {caption="MER — Eventos y salidas"}
@startuml
hide circle
hide methods
skinparam dpi 150
skinparam shadowing false
skinparam defaultFontSize 11
skinparam linetype ortho
skinparam class {
  BackgroundColor White
  BorderColor #1B3A8C
  ArrowColor #0F2557
  HeaderBackgroundColor #E8EEF8
}

entity animales {
  * id : SERIAL <<PK>>
}
entity recintos {
  * id : SERIAL <<PK>>
}
entity areas {
  * id : SERIAL <<PK>>
}
entity granjas {
  * id : SERIAL <<PK>>
}
entity pesajes {
  * id : SERIAL <<PK>>
  --
  * id_animal : INT <<FK>>
  * fecha : DATE
  * peso_gramos : NUMERIC(10,2)
  fuera_rango : BOOLEAN
}
entity tratamientos {
  * id : SERIAL <<PK>>
  --
  id_animal : INT <<FK>>
  id_recinto : INT <<FK>>
  id_area : INT <<FK>>
  * tipo : VARCHAR(20)
  * producto : VARCHAR(150)
  dosis, via, diagnostico, responsable
  * fecha_inicio, fecha_termino : DATE
  * duracion_dias : INT
  estado : VARCHAR(20)
}
entity movimientos {
  * id : SERIAL <<PK>>
  --
  * tipo : VARCHAR(20)
  * id_animal : INT <<FK>>
  id_granja_origen, id_granja_destino : INT <<FK>>
  id_recinto_origen, id_recinto_destino : INT <<FK>>
  * fecha : DATE
  motivo : TEXT
  excedio_capacidad, aviso_area : BOOLEAN
}
entity mortalidades {
  * id : SERIAL <<PK>>
  --
  id_animal : INT <<FK>>
  id_recinto : INT <<FK>>
  * fecha : DATE
  * cantidad : INT
  clasificacion, categoria, causa, tipo
  anulado : BOOLEAN
  motivo_anulacion : TEXT
}
entity mortalidad_animales {
  * id_mortalidad : INT <<PK, FK>>
  * id_animal : INT <<PK, FK>>
  --
  id_categoria : INT <<FK>>
  * estado_previo : VARCHAR(20)
}
entity ventas {
  * id : SERIAL <<PK>>
  --
  id_animal : INT <<FK>>
  * fecha : DATE
  * cantidad : INT
  clasificacion, categoria
  comprador, precio
  tipo_comprobante, serie, numero
  anulado : BOOLEAN
  motivo_anulacion : TEXT
}
entity venta_animales {
  * id_venta : INT <<PK, FK>>
  * id_animal : INT <<PK, FK>>
  --
  id_categoria : INT <<FK>>
  * estado_previo : VARCHAR(20)
}
entity conteos_inventario {
  * id : SERIAL <<PK>>
  --
  * id_recinto : INT <<FK>>
  * fecha : DATE
  * contados_m, contados_h : INT
  * registrados_m, registrados_h : INT
  observaciones : TEXT
}
entity conteo_pesos {
  * id_conteo : INT <<PK, FK>>
  * orden : INT <<PK>>
  --
  * peso_gramos : NUMERIC(10,2)
}

pesajes -[hidden]down- mortalidades
tratamientos -[hidden]down- ventas
movimientos -[hidden]down- conteos_inventario
animales ||--o{ pesajes
animales |o--o{ tratamientos
recintos |o--o{ tratamientos
areas |o--o{ tratamientos
animales ||--o{ movimientos
recintos |o--o{ movimientos : origen / destino
granjas |o--o{ movimientos : origen / destino
animales |o--o{ mortalidades
recintos |o--o{ mortalidades
mortalidades ||--o{ mortalidad_animales
animales ||--o{ mortalidad_animales
animales |o--o{ ventas
ventas ||--o{ venta_animales
animales ||--o{ venta_animales
recintos ||--o{ conteos_inventario
conteos_inventario ||--o{ conteo_pesos
@enduml
```

```plantuml {caption="MER — Configuración y auditoría"}
@startuml
hide circle
hide methods
skinparam dpi 150
skinparam shadowing false
skinparam defaultFontSize 11
skinparam linetype ortho
skinparam class {
  BackgroundColor White
  BorderColor #1B3A8C
  ArrowColor #0F2557
  HeaderBackgroundColor #E8EEF8
}

entity granjas {
  * id : SERIAL <<PK>>
}
entity usuarios {
  * id : SERIAL <<PK>>
}
entity animales {
  * id : SERIAL <<PK>>
}
entity config_alertas {
  * id : SERIAL <<PK>>
  --
  * id_granja : INT <<FK>>
  * tipo : VARCHAR(50)
  * dias : INT
  activo : BOOLEAN
  * editado : BOOLEAN
}
entity rangos_peso {
  * id : SERIAL <<PK>>
  --
  * id_granja : INT <<FK>>
  * categoria : VARCHAR(50)
  * min_gramos, max_gramos : INT
}
entity config_ranking {
  * id : SERIAL <<PK>>
  --
  * id_granja : INT <<FK, UQ>>
  ponderacion_partos, ponderacion_camada
  ponderacion_destete, ponderacion_mortalidad
  ponderacion_peso_nacimiento
  ponderacion_peso_destete
  ponderacion_prenez_macho : NUMERIC
}
entity secuencias_codigo {
  * id_granja : INT <<PK, FK>>
  * prefijo : VARCHAR(10) <<PK>>
  --
  * ultimo : INT
}
entity alertas_descarte {
  * id : SERIAL <<PK>>
  --
  * id_granja : INT <<FK>>
  * tipo : VARCHAR(50)
  id_animal : INT <<FK>>
  id_referencia : INT
  motivo : TEXT
}
entity audit_log {
  * id : SERIAL <<PK>>
  --
  id_usuario : INT <<FK>>
  id_granja : INT <<FK>>
  * accion : VARCHAR(100)
  entidad : VARCHAR(80)
  id_entidad : INT
  antes, despues : JSONB
  detalle : TEXT
}

config_alertas -[hidden]down- alertas_descarte
rangos_peso -[hidden]down- audit_log
granjas ||--o{ config_alertas
granjas ||--o{ rangos_peso
granjas ||--o| config_ranking
granjas ||--o{ secuencias_codigo
granjas ||--o{ alertas_descarte
animales |o--o{ alertas_descarte
usuarios |o--o{ alertas_descarte
usuarios |o--o{ audit_log
granjas |o--o{ audit_log
@enduml
```

### 3.2. Del modelo conceptual al modelo físico

El modelo conceptual del dominio (Entregable 1) describe el negocio; el físico lo implementa con algunos ajustes que evitan duplicar información:

| Concepto del dominio | Implementación física | Ajuste y motivo |
|--------------------|----------------------------|--------------------------------------------|
| CUY | `animales` | Se generaliza a cualquier especie; el código se normaliza en `codigo_norm` para evitar duplicados como `UM24` / `UM 24`. |
| RAZA, JAULA | `razas`, `recintos` (dentro de `areas`) | Se añade el nivel *área* para agrupar jaulas por propósito. La tabla se llama `recintos` porque la plataforma admite otras especies; *jaula* es el nombre que ve el usuario de cuyes. |
| EMPADRE / DETALLE_EMPADRE | `empadres` / `empadre_hembras` | La hembra guarda su resultado (preñez, vacía, aborto). El lote guarda si está abierto o cerrado; sus pesos del macho son pesajes (`id_pesaje_antes`, `id_pesaje_despues`). |
| PARTO, NACIMIENTO, CAMADA | `partos`, `parto_pesos` + `animales.id_parto_origen` | Los tres conceptos describen el mismo evento: se fusionan en `partos`, y cada cría apunta a su parto (genealogía). El peso de cada cría es una fila de `parto_pesos`. |
| DESTETE | `destetes`, `destete_pesos` | Se registra por camada (un destete por parto), con una fila por cría pesada. |
| MOVIMIENTO_JAULA | `movimientos` | Se amplía para traslados entre granjas (`tipo = transfer`). |
| PESO, SANIDAD | `pesajes`, `tratamientos` | Un pesaje por fila; el tratamiento puede aplicarse a un animal, una jaula o un área. |
| MORTALIDAD, VENTA | `mortalidades` / `mortalidad_animales`, `ventas` / `venta_animales` | Admiten registro individual o por lote, y anulación con motivo. La tabla hija guarda qué animales salieron y cómo estaban, para devolverlos si se anula. |
| DESCARTE | `animales.estado = 'descarte'` | No necesita tabla propia: es un estado del animal con fecha y motivo. Su destino queda en la venta o la mortalidad que lo da de baja. |
| SELECCION_REPRODUCTOR | ranking (`config_ranking`) + cambio de categoría a *reemplazo* | La selección se calcula con el ranking; el resultado se guarda en el animal y en la auditoría. |
| INVENTARIO | `conteos_inventario`, `conteo_pesos` | Guarda el conteo físico y lo registrado en ese momento; la diferencia se calcula al consultar. |

### 3.3. Integridad referencial

La base de datos —no solo la aplicación— impide datos inconsistentes mediante tres tipos de restricciones:

| Mecanismo | Dónde se aplica | Efecto |
|----------------------|------------------------------|--------------------------------------------|
| Claves foráneas (`FOREIGN KEY`) | Toda relación entre tablas | No se puede registrar un parto de una hembra inexistente ni un pesaje de un animal que no existe. |
| `ON DELETE CASCADE` | Dependientes puros: `usuario_granjas`, `areas`, `recintos`, `empadre_hembras`, `destetes`, `parto_pesos`, `destete_pesos`, `conteo_pesos`, `venta_animales`, `mortalidad_animales`, `animal_particularidades` y configuración | Si se eliminara el registro padre, sus dependientes no quedan huérfanos. En la práctica no se borra (borrado lógico). |
| `ON DELETE SET NULL` | `recintos.id_area` | Si un área desaparece, sus jaulas quedan sin área en lugar de borrarse. |
| `UNIQUE` | `email`; código de animal por granja; nombre de área por granja; código de jaula por área; raza y categoría por especie; hembra por empadre; un destete por parto; un peso por cría (sexo y orden) en cada parto y destete | Evita duplicados que en Excel eran frecuentes. |
| `CHECK` | Rol, sexo (M/H), estado del animal, estado y resultado del empadre, tipo de tratamiento y de movimiento; cantidades y pesos mayores que cero | Solo se aceptan valores del dominio. |

Las claves foráneas que se agregaron después de crear el esquema (jaulas de recría del destete, animal de una alerta ocultada y granja de la bitácora) se declaran `NOT VALID` y luego se validan: así la actualización no falla si existieran datos antiguos inconsistentes, y los registros nuevos siempre se controlan. La única referencia sin clave foránea es `alertas_descarte.id_referencia`, de forma intencional, porque puede apuntar a un empadre o a un parto.

Dos reglas de negocio requieren más que una restricción declarativa y se garantizan dentro de la transacción:

- **Comprobante único:** antes de registrar una venta se bloquea el comprobante (`pg_advisory_xact_lock`) y se verifica que ninguna venta no anulada lo haya usado. No puede ser un índice `UNIQUE`, porque una venta de descartes guarda una fila por animal con el mismo comprobante.
- **Una sola baja por animal:** la venta y la mortalidad solo cambian el estado de un animal que sigue en la población; si otro usuario ya lo dio de baja, la operación se revierte.

## 4. Normalización

### 4.1. Punto de partida: las planillas de Excel

La unidad registra cada reproductora en una hoja de Excel (planilla *Registro Individual de Cuyes*). El encabezado de la hoja tiene los datos de la hembra —**Código:** U01 · **Jaula:** "Jaula: 01" · **Raza:** Perú · **Particularidades:** "MURIO"— y debajo hay una fila por parto:

| Parto | Macho | Empadre | Nacimiento | Camada | Muertos | Pesos machos (g) | Pesos hembras (g) | Destete |
|-------|-------|---------|-----------|--------|--------|-----------|-----------|---------|
| 1 | M12 | 10/01/25 | 18/03/25 | 3 | 0 | 120, 115 | 110 | 02/04/25 |
| 2 | M12 | 05/04/25 | 11/06/25 | 2 | 1 | 125 | — | 26/06/25 |

Esta estructura tiene los problemas clásicos de una relación sin normalizar: celdas con varios valores ("120, 115"), texto mezclado con datos ("Jaula: 01"), una hoja distinta por hembra en lugar de una tabla común, y datos del macho y de la fecha de empadre que se repiten en las hojas de todas las hembras del mismo lote.

### 4.2. Primera forma normal (1FN)

*Regla: cada celda contiene un solo valor y no hay grupos repetidos.*

- Cada parto pasa a ser una fila de la tabla `partos`, en lugar de columnas repetidas en la hoja de la hembra.
- "Jaula: 01" se separa en una referencia a la jaula (`id_recinto`); las particularidades, que son varias notas fechadas, pasan a `animal_particularidades`.
- Las hembras de un empadre se registran una por fila en `empadre_hembras`.
- "120, 115" pasa a una fila por cría en `parto_pesos`, identificada por el parto, el sexo y el orden. El mismo diseño se usa en `destete_pesos` y, para las muestras de un conteo, en `conteo_pesos`. Antes eran columnas numeradas (`peso_m1`, `peso_m2`, `peso_m3`…): un grupo repetido que dejaba celdas vacías y limitaba la camada a tres crías por sexo.

### 4.3. Segunda forma normal (2FN)

*Regla: todo atributo depende de la clave completa.*

Si un parto se identificara por *(código de hembra, número de parto)*, la raza y la jaula dependerían solo de la hembra, no del parto. Por eso esos datos se trasladan a `animales`, y cada tabla usa una clave sustituta (`id`) con las referencias necesarias. Las tablas puente (`usuario_granjas`, `empadre_hembras`) no llevan clave sustituta: su clave primaria es la pareja (`id_usuario`, `id_granja`) o (`id_empadre`, `id_hembra`), y sus únicos atributos propios, como `resultado`, dependen de la pareja completa. Lo mismo ocurre en las tablas de pesos: `peso_gramos` depende del parto, el sexo y el orden a la vez, no de una parte de la clave.

### 4.4. Tercera forma normal (3FN)

*Regla: ningún atributo depende de otro atributo que no sea la clave.*

- El macho y la fecha de empadre dependen del **empadre**, no del parto: se guardan en `empadres` y el parto solo referencia `id_empadre`.
- El nombre de la raza depende de la raza, y la especie de la raza depende de la raza: catálogos `razas`, `categorias` y `especies`.
- La edad, el total de la camada y la diferencia de un conteo se calculan a partir de otros campos, por lo que no se almacenan. Por ejemplo, la diferencia de `conteos_inventario` se obtiene restando lo registrado de lo contado.
- La cantidad de hembras y de preñadas de un empadre se cuenta en `empadre_hembras`, y el peso promedio de una camada o de una muestra se obtiene de sus pesos. Guardarlos en el padre permitía que el número escrito a mano contradijera el detalle.
- El peso del macho antes y después del empadre depende del **pesaje**, no del empadre: `empadres` solo referencia los dos pesajes, y el historial del animal y el empadre muestran siempre el mismo valor.
- El cierre de un empadre era una marca dentro del texto de `notas`; ahora es el atributo `estado` (*abierto* o *cerrado*), con sus valores controlados por la base.

### 4.5. Desnormalizaciones controladas

Algunos datos se guardan de forma redundante, o en texto, a propósito. Cada caso está justificado:

| Dato | Forma normal que relaja | Por qué se mantiene |
|--------------------|------------|----------------------------------------------|
| Peso de cada cría en `parto_pesos` / `destete_pesos` y también en `pesajes` | 3FN (mismo peso en dos lugares) | Son dos hechos distintos: la camada que se pesó y el historial individual. Los registros antiguos tienen los pesos de la camada sin saber de qué cría es cada uno, así que no siempre se puede derivar uno del otro. Ambas filas se escriben en la misma transacción. |
| `partos.id_granja` | 3FN (derivable de la madre) | La madre puede trasladarse a otra granja; el parto pertenece a la granja donde ocurrió. |
| `recintos.id_granja` | 3FN (derivable del área) | Una jaula puede no tener área y aun así pertenece a una granja. |
| `ventas` y `mortalidades`: `clasificacion`, `categoria` en texto y `cantidad` | 3FN | Las bajas por lote y los nacidos muertos no tienen un animal asociado; el texto conserva cómo se registró aunque el catálogo cambie. |
| `ventas.id_animal`, `mortalidades.id_animal` | 3FN (derivable de la tabla hija) | Identifica la salida de un solo animal en registros anteriores a `venta_animales` y `mortalidad_animales`. |
| `animales.estado`, `fecha_baja`, `motivo_baja` | 3FN (derivable de la salida) | Un animal marcado como descarte todavía no tiene venta ni mortalidad; el estado se usa en casi todas las consultas. |
| `animales.codigo_norm` | 3FN (derivado de `codigo`) | Permite un índice único que impide duplicados con distinta escritura. |
| `tratamientos.fecha_termino` | 3FN (inicio + duración) | Permite consultar rápido los tratamientos en curso y sus alertas. |
| `tratamientos.responsable` en texto | 3FN | Quien indica o aplica el tratamiento puede ser un veterinario sin cuenta en el sistema. |
| `movimientos.id_granja_origen`, `id_granja_destino` | 3FN (en una reubicación son iguales) | Reubicaciones y traslados comparten la misma forma y los mismos reportes. |
| `rangos_peso.categoria` en texto | 3FN | La clave es un *tipo* de rango, que incluye valores que no son categorías del catálogo (`destete`, `default`). |

Tampoco se consideran errores de normalización estos casos:

- `conteos_inventario.registrados_m` y `registrados_h` guardan lo que el sistema tenía **en ese momento**, un dato histórico que ya no podría recalcularse.
- `config_ranking` tiene una columna por criterio, pero no es un grupo repetido: son siete criterios fijos y distintos, cada uno con su propia regla de cálculo.
- `audit_log.detalle` es el resumen que lee el usuario; `antes` y `despues` guardan el registro completo.

**Cambios de la revisión del esquema (issue #67).** Se aplicaron en cuatro partes, sin perder datos:

| Parte | Cambio |
|----------|------------------------------------------------------------------|
| A. Columnas sin uso | Se quitaron `animales.destino_descarte` (el destino ya queda en la venta o la mortalidad), `ventas.estado` (siempre valía *registrada*; el estado real es `anulado`), `partos.updated_at` (un parto no se edita) y `peso_rangos.updated_by` (el cambio ya queda en la auditoría). Las tablas puente usan clave compuesta. |
| B. Datos derivados | Se quitaron `cantidad_hembras`, `cantidad_prenadas`, `peso_antes` y `peso_despues` de `empadres`, y `peso_promedio` de `destetes`. El cierre del empadre pasó de las notas a `estado`. |
| C. Grupos repetidos | Los pesos numerados de partos, destetes y conteos pasaron a `parto_pesos`, `destete_pesos` y `conteo_pesos`. |
| D. Nombres | Una sola convención para tablas y columnas (ver *Convenciones* del diccionario de datos). |

Lo que se había escrito a mano y no coincide con el detalle (por ejemplo, un empadre con más hembras anotadas que registradas) no se puede reconstruir desde otras tablas. Ese valor se conserva en `audit_log` con la acción *migrar*. En los destetes antiguos que solo tenían el promedio de la camada, ese valor queda como un único peso con sexo `X` (sin distinguir).

## 5. Modelo NoSQL (si aplica)

### 5.1. Aplicabilidad

No se utiliza una base de datos NoSQL. El núcleo del negocio exige relaciones obligatorias (madre–parto–crías, animal–jaula), transacciones que cambian varias tablas a la vez y reportes que cruzan datos. Un modelo de documentos tendría que duplicar esas relaciones dentro de cada documento y mantenerlas sincronizadas por código, justamente el problema que el sistema busca eliminar. La comparación completa está en *Justificación de la elección*.

### 5.2. Componente semiestructurado: la bitácora de auditoría

La única información sin estructura fija es la **copia del registro antes y después de cada cambio**, porque cada tabla tiene columnas distintas. Para ese caso se usa el tipo `JSONB` de PostgreSQL en `audit_log.antes` y `audit_log.despues`: cada fila guarda un documento JSON, como lo haría una base documental, pero dentro de la misma base relacional y de la misma transacción. Ejemplo de un registro al cambiar un animal de jaula:

```json
{
  "accion": "editar",
  "entidad": "animal",
  "id_entidad": 157,
  "antes":   { "codigo": "U101", "id_recinto": 20, "estado": "activo" },
  "despues": { "codigo": "U101", "id_recinto": 23, "estado": "activo" },
  "detalle": "Reubicación a jaula 23"
}
```

Cada copia conserva los nombres de columna que tenía la tabla el día del cambio; por eso los registros anteriores a la revisión del esquema muestran nombres como `id_jaula`. La bitácora no se reescribe.

Este enfoque aporta la flexibilidad documental donde se necesita sin perder las ventajas del modelo relacional en el resto del sistema.

## 6. Diccionario de datos

### 6.1. Convenciones

- **Idioma y forma:** tablas y columnas en español, en minúsculas y separadas por guion bajo. Solo quedan en inglés los nombres técnicos `audit_log`, `created_by`, `created_at` y `updated_at`, que son los habituales para ese fin.
- **Tablas:** en plural (`partos`, `mortalidades`). Las tablas hijas llevan al padre en singular (`parto_pesos`, `venta_animales`) y las de configuración empiezan con `config_`.
- **Claves:** `id` autoincremental (`SERIAL`), salvo en las tablas puente y de detalle, cuya clave primaria es compuesta. Las claves foráneas son `id_` más la tabla en singular (`id_recinto`) o el papel que cumple el registro (`id_macho`, `id_hembra`, `id_recinto_origen`).
- **Fechas:** la fecha propia de un evento se llama `fecha`; las demás llevan apellido (`fecha_nacimiento`, `fecha_resultado`). Se guardan en `DATE`, y las de control en `TIMESTAMP`.
- **Sexo:** sufijos `_m` (machos) y `_h` (hembras) en todos los conteos.
- **Pesos y ponderaciones:** `peso` se usa solo para gramos, con `NUMERIC(10,2)`; la importancia de un criterio del ranking es `ponderacion_`.
- **Estado lógico:** siempre `activo` (catálogos y estructura) o `anulado` (ventas y mortalidades).
- **Auditoría:** `created_by` y `created_at` van en las tablas donde el usuario registra hechos (partos, pesajes, ventas…); `updated_at`, en las que guardan el estado vigente de algo y se corrigen con el tiempo (usuarios, granjas, áreas, jaulas, animales, empadres, rangos y ranking). Quién hizo cada cambio, y el valor anterior, queda siempre en `audit_log`.

### 6.2. Tablas

<!-- diccionario:inicio -->

#### Seguridad y estructura

**`usuarios`** — Cuentas de acceso al sistema y su rol.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `nombre` | VARCHAR(100) | No | — | — | Nombre visible. |
| `email` | VARCHAR(150) | No | — | Único | Correo de inicio de sesión (único). |
| `password_hash` | VARCHAR(255) | No | — | — | Contraseña cifrada con bcrypt; nunca se guarda en texto plano. |
| `rol` | VARCHAR(20) | No | — | Valores: superadmin, admin, encargado, supervisor, auxiliar | Rol que determina los permisos. |
| `activo` | BOOLEAN | Sí | — | Defecto: true | Falso si fue dado de baja (borrado lógico). |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó la cuenta. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |
| `updated_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de la última modificación. |

**`usuario_granjas`** — Granjas en las que puede operar cada usuario (relación N:M).

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id_usuario` | INTEGER | No | PK, FK → usuarios | Borra en cascada | Usuario autorizado. |
| `id_granja` | INTEGER | No | PK, FK → granjas | Borra en cascada | Granja a la que tiene acceso. |

**`especies`** — Especies que maneja la plataforma (catálogo raíz).

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `nombre` | VARCHAR(50) | No | — | Único | Nombre visible. |
| `activo` | BOOLEAN | Sí | — | Defecto: true | Falso si fue dado de baja (borrado lógico). |

**`granjas`** — Unidades de crianza; cada una pertenece a una especie.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `nombre` | VARCHAR(100) | No | — | Único | Nombre visible. |
| `id_especie` | INTEGER | No | FK → especies | — | Especie que se cría en la granja. |
| `ubicacion` | VARCHAR(200) | Sí | — | — | Ubicación física de la granja. |
| `activo` | BOOLEAN | Sí | — | Defecto: true | Falso si fue dado de baja (borrado lógico). |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |
| `updated_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de la última modificación. |

**`areas`** — Agrupaciones de jaulas dentro de una granja según su propósito.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | Borra en cascada | Granja a la que pertenece el registro. |
| `nombre` | VARCHAR(100) | No | — | — | Nombre visible. |
| `proposito` | VARCHAR(50) | No | — | — | Uso del área (maternidad, recría, engorde, empadre…). |
| `activo` | BOOLEAN | Sí | — | Defecto: true | Falso si fue dado de baja (borrado lógico). |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |
| `updated_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de la última modificación. |

Unicidad compuesta: (`id_granja`, `nombre`).

**`recintos`** — Jaulas o pozas donde se alojan los animales.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | Borra en cascada | Granja a la que pertenece el registro. |
| `id_area` | INTEGER | Sí | FK → areas | Queda nulo al borrar | Área a la que pertenece la jaula (opcional). |
| `codigo` | VARCHAR(50) | No | — | — | Código visible de la jaula, único dentro del área. |
| `capacidad_maxima` | INTEGER | Sí | — | — | Animales que admite; superarla exige confirmación. |
| `activo` | BOOLEAN | Sí | — | Defecto: true | Falso si fue dado de baja (borrado lógico). |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |
| `updated_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de la última modificación. |

Unicidad compuesta: (`id_area`, `codigo`).

**`razas`** — Catálogo de razas o líneas genéticas por especie.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_especie` | INTEGER | No | FK → especies | — | Especie a la que pertenece. |
| `nombre` | VARCHAR(100) | No | — | — | Nombre visible. |
| `activo` | BOOLEAN | Sí | — | Defecto: true | Falso si fue dado de baja (borrado lógico). |

Unicidad compuesta: (`id_especie`, `nombre`).

**`categorias`** — Catálogo de etapas o categorías productivas por especie.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_especie` | INTEGER | No | FK → especies | — | Especie a la que pertenece. |
| `nombre` | VARCHAR(100) | No | — | — | Nombre visible. |
| `proposito_area` | VARCHAR(50) | Sí | — | — | Propósito de área donde debe ubicarse esta categoría. |
| `activo` | BOOLEAN | Sí | — | Defecto: true | Falso si fue dado de baja (borrado lógico). |

Unicidad compuesta: (`id_especie`, `nombre`).

#### Animal y reproducción

**`animales`** — Ficha individual de cada animal: identidad, ubicación, estado y origen.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | — | Granja a la que pertenece el registro. |
| `codigo` | VARCHAR(50) | No | — | — | Código del animal tal como se escribió. |
| `codigo_norm` | VARCHAR(50) | No | — | — | Código normalizado (mayúsculas, sin espacios) para búsqueda y unicidad. |
| `sexo` | CHAR(1) | No | — | Valores: M, H | M = macho, H = hembra. |
| `id_raza` | INTEGER | Sí | FK → razas | — | Raza del animal. |
| `id_categoria` | INTEGER | Sí | FK → categorias | — | Categoría productiva actual. |
| `id_recinto` | INTEGER | Sí | FK → recintos | — | Jaula donde se encuentra. |
| `fecha_nacimiento` | DATE | Sí | — | — | Fecha de nacimiento. |
| `estado` | VARCHAR(20) | Sí | — | Valores: activo, baja_muerte, baja_venta, descarte; Defecto: 'activo' | Situación del animal en la población. |
| `fecha_baja` | DATE | Sí | — | — | Fecha en que salió de la población activa. |
| `motivo_baja` | TEXT | Sí | — | — | Causa de la baja. |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |
| `updated_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de la última modificación. |
| `id_parto_origen` | INTEGER | Sí | FK → partos | — | Parto en el que nació (genealogía: madre y empadre). |

Unicidad compuesta: (`id_granja`, `codigo_norm`).

**`animal_particularidades`** — Notas fechadas sobre un animal (rasgos, eventos, observaciones).

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_animal` | INTEGER | No | FK → animales | Borra en cascada | Animal involucrado. |
| `fecha` | DATE | No | — | Defecto: fecha actual | Fecha de la nota. |
| `texto` | TEXT | No | — | — | Contenido de la nota. |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |

**`empadres`** — Lote de apareamiento de un macho en una jaula.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | — | Granja a la que pertenece el registro. |
| `id_macho` | INTEGER | Sí | FK → animales | — | Macho reproductor del lote. |
| `id_recinto` | INTEGER | Sí | FK → recintos | — | Jaula del empadre. |
| `fecha` | DATE | No | — | — | Inicio del empadre; base para proyectar el parto (+67 días). |
| `estado` | VARCHAR(20) | No | — | Valores: abierto, cerrado; Defecto: 'abierto' | Abierto, o cerrado cuando el macho vuelve a su jaula. |
| `id_pesaje_antes` | INTEGER | Sí | FK → pesajes | — | Pesaje del macho al iniciar. |
| `id_pesaje_despues` | INTEGER | Sí | FK → pesajes | — | Pesaje del macho al terminar. |
| `notas` | TEXT | Sí | — | — | Comentarios del empadre. |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |
| `updated_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de la última modificación. |

**`empadre_hembras`** — Hembras que participan en cada empadre y su resultado.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id_empadre` | INTEGER | No | PK, FK → empadres | Borra en cascada | Empadre al que pertenece. |
| `id_hembra` | INTEGER | No | PK, FK → animales | — | Hembra participante. |
| `resultado` | VARCHAR(20) | Sí | — | Valores: abierto, prenez, vacia, aborto, murio; Defecto: 'abierto' | Resultado reproductivo de la hembra en el lote. |
| `fecha_resultado` | DATE | Sí | — | — | Fecha en que se registró el resultado. |

**`partos`** — Parto de una hembra con la camada nacida.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | — | Granja donde ocurrió el parto. |
| `id_hembra` | INTEGER | No | FK → animales | — | Madre. |
| `id_empadre` | INTEGER | Sí | FK → empadres | — | Empadre que originó el parto (padre). |
| `fecha` | DATE | No | — | — | Fecha del parto. |
| `vivos_m` | INTEGER | Sí | — | Defecto: 0 | Crías macho nacidas vivas. |
| `vivos_h` | INTEGER | Sí | — | Defecto: 0 | Crías hembra nacidas vivas. |
| `muertos` | INTEGER | Sí | — | Defecto: 0 | Crías nacidas muertas. |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |

**`parto_pesos`** — Peso al nacer de cada cría pesada de un parto.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id_parto` | INTEGER | No | PK, FK → partos | Borra en cascada | Parto al que pertenece la cría. |
| `sexo` | CHAR(1) | No | PK | Valores: M, H | Sexo de la cría (M o H). |
| `orden` | INTEGER | No | PK | > 0 | Número de la cría dentro de su sexo. |
| `peso_gramos` | NUMERIC(10,2) | No | — | > 0 | Peso en gramos. |

**`destetes`** — Destete de la camada de un parto.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_parto` | INTEGER | No | FK → partos | Borra en cascada | Parto cuya camada se desteta. |
| `fecha` | DATE | No | — | — | Fecha del destete. |
| `destetados_m` | INTEGER | Sí | — | Defecto: 0 | Machos destetados. |
| `destetados_h` | INTEGER | Sí | — | Defecto: 0 | Hembras destetadas. |
| `muertos` | INTEGER | Sí | — | Defecto: 0 | Crías muertas antes del destete. |
| `id_recinto_m` | INTEGER | Sí | FK → recintos | — | Jaula de recría de los machos. |
| `id_recinto_h` | INTEGER | Sí | FK → recintos | — | Jaula de recría de las hembras. |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |

**`destete_pesos`** — Peso de cada cría pesada en el destete.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id_destete` | INTEGER | No | PK, FK → destetes | Borra en cascada | Destete al que pertenece la cría. |
| `sexo` | CHAR(1) | No | PK | Valores: M, H, X | Sexo de la cría (M o H); X = peso único de la camada en registros antiguos. |
| `orden` | INTEGER | No | PK | > 0 | Número de la cría dentro de su sexo. |
| `peso_gramos` | NUMERIC(10,2) | No | — | > 0 | Peso en gramos. |

#### Eventos y salidas

**`pesajes`** — Controles de peso individuales.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | — | Granja a la que pertenece el registro. |
| `id_animal` | INTEGER | No | FK → animales | — | Animal involucrado. |
| `fecha` | DATE | No | — | — | Fecha del evento. |
| `peso_gramos` | NUMERIC(10,2) | No | — | > 0 | Peso registrado en gramos. |
| `fuera_rango` | BOOLEAN | Sí | — | Defecto: false | Verdadero si quedó fuera del rango de su categoría (se confirmó). |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |

**`tratamientos`** — Tratamientos sanitarios a un animal, jaula o área.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | — | Granja a la que pertenece el registro. |
| `id_animal` | INTEGER | Sí | FK → animales | — | Animal tratado (si es individual). |
| `id_recinto` | INTEGER | Sí | FK → recintos | — | Jaula tratada (si es colectivo). |
| `id_area` | INTEGER | Sí | FK → areas | — | Área tratada (si es colectivo). |
| `tipo` | VARCHAR(20) | No | — | Valores: preventivo, curativo | Preventivo o curativo. |
| `producto` | VARCHAR(150) | No | — | — | Medicamento o producto aplicado. |
| `dosis` | VARCHAR(100) | Sí | — | — | Dosis aplicada. |
| `via` | VARCHAR(50) | Sí | — | — | Vía de administración. |
| `fecha_inicio` | DATE | No | — | — | Inicio del tratamiento. |
| `duracion_dias` | INTEGER | No | — | > 0 | Duración en días. |
| `fecha_termino` | DATE | No | — | — | Fin previsto (inicio + duración). |
| `diagnostico` | TEXT | Sí | — | — | Diagnóstico que motivó el tratamiento. |
| `responsable` | VARCHAR(100) | Sí | — | — | Persona que lo indicó o aplicó. |
| `estado` | VARCHAR(20) | Sí | — | Valores: en_curso, terminado; Defecto: 'en_curso' | En curso o terminado. |
| `motivo_cierre` | TEXT | Sí | — | — | Observación al finalizar. |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |

**`movimientos`** — Traslados de animales entre jaulas o entre granjas.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `tipo` | VARCHAR(20) | No | — | Valores: relocate, transfer | relocate = dentro de la granja; transfer = a otra granja. |
| `id_animal` | INTEGER | No | FK → animales | — | Animal involucrado. |
| `id_granja_origen` | INTEGER | Sí | FK → granjas | — | Granja de origen. |
| `id_granja_destino` | INTEGER | Sí | FK → granjas | — | Granja de destino. |
| `id_recinto_origen` | INTEGER | Sí | FK → recintos | — | Jaula de origen. |
| `id_recinto_destino` | INTEGER | Sí | FK → recintos | — | Jaula de destino. |
| `fecha` | DATE | No | — | — | Fecha del evento. |
| `motivo` | TEXT | Sí | — | — | Motivo del traslado. |
| `excedio_capacidad` | BOOLEAN | Sí | — | Defecto: false | Verdadero si se confirmó un sobrecupo. |
| `aviso_area` | BOOLEAN | Sí | — | Defecto: false | Verdadero si el animal quedó fuera del área de su categoría. |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |

**`mortalidades`** — Bajas por muerte (individuales o por lote).

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | — | Granja a la que pertenece el registro. |
| `id_animal` | INTEGER | Sí | FK → animales | — | Animal fallecido (vacío si es un lote). |
| `fecha` | DATE | No | — | — | Fecha del evento. |
| `clasificacion` | VARCHAR(50) | Sí | — | — | Raza del animal, o *descarte*, tal como se registró (texto histórico). |
| `categoria` | VARCHAR(50) | Sí | — | — | Categoría productiva tal como se registró (texto histórico). |
| `cantidad` | INTEGER | No | — | > 0 | Número de animales del registro. |
| `causa` | TEXT | Sí | — | — | Causa probable de la muerte. |
| `tipo` | VARCHAR(20) | Sí | — | Defecto: 'general' | General o neonatal (nacidos muertos). |
| `observaciones` | TEXT | Sí | — | — | Comentarios libres. |
| `id_recinto` | INTEGER | Sí | FK → recintos | — | Jaula donde ocurrió. |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |
| `anulado` | BOOLEAN | Sí | — | Defecto: false | Verdadero si el registro fue anulado (no cuenta en los cálculos). |
| `motivo_anulacion` | TEXT | Sí | — | — | Justificación de la anulación. |

**`mortalidad_animales`** — Animales dados de baja en cada mortalidad y cómo estaban antes.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id_mortalidad` | INTEGER | No | PK, FK → mortalidades | Borra en cascada | Mortalidad a la que pertenece. |
| `id_animal` | INTEGER | No | PK, FK → animales | — | Animal involucrado. |
| `id_categoria` | INTEGER | Sí | FK → categorias | — | Categoría del animal al momento de la salida. |
| `estado_previo` | VARCHAR(20) | No | — | Defecto: 'activo' | Estado del animal antes de la salida (se restaura al anular). |
| `fecha_baja_previa` | DATE | Sí | — | — | Fecha de baja que tenía antes, si era descarte. |
| `motivo_baja_previo` | TEXT | Sí | — | — | Motivo de baja que tenía antes, si era descarte. |

**`ventas`** — Salidas comerciales respaldadas por comprobante.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | — | Granja a la que pertenece el registro. |
| `id_animal` | INTEGER | Sí | FK → animales | — | Animal vendido (vacío si es un lote). |
| `fecha` | DATE | No | — | — | Fecha del evento. |
| `clasificacion` | VARCHAR(50) | Sí | — | — | Raza del animal, o *descarte*, tal como se registró (texto histórico). |
| `categoria` | VARCHAR(50) | Sí | — | — | Categoría productiva tal como se registró (texto histórico). |
| `cantidad` | INTEGER | No | — | > 0 | Número de animales del registro. |
| `comprador` | VARCHAR(100) | Sí | — | — | Nombre del comprador. |
| `precio` | NUMERIC(10,2) | Sí | — | — | Importe total (S/). |
| `tipo_comprobante` | VARCHAR(20) | Sí | — | — | Tipo de comprobante emitido por la caja UNAS. |
| `serie` | VARCHAR(10) | Sí | — | — | Serie del comprobante. |
| `numero` | VARCHAR(20) | Sí | — | — | Número del comprobante. |
| `observaciones` | TEXT | Sí | — | — | Comentarios libres. |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |
| `anulado` | BOOLEAN | Sí | — | Defecto: false | Verdadero si el registro fue anulado (no cuenta en los cálculos). |
| `motivo_anulacion` | TEXT | Sí | — | — | Justificación de la anulación. |

**`venta_animales`** — Animales que salieron en cada venta y cómo estaban antes.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id_venta` | INTEGER | No | PK, FK → ventas | Borra en cascada | Venta a la que pertenece. |
| `id_animal` | INTEGER | No | PK, FK → animales | — | Animal involucrado. |
| `id_categoria` | INTEGER | Sí | FK → categorias | — | Categoría del animal al momento de la salida. |
| `estado_previo` | VARCHAR(20) | No | — | Defecto: 'activo' | Estado del animal antes de la salida (se restaura al anular). |
| `fecha_baja_previa` | DATE | Sí | — | — | Fecha de baja que tenía antes, si era descarte. |
| `motivo_baja_previo` | TEXT | Sí | — | — | Motivo de baja que tenía antes, si era descarte. |

**`conteos_inventario`** — Conteos físicos de jaulas conciliados con lo registrado (CU-06).

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | — | Granja a la que pertenece el registro. |
| `id_recinto` | INTEGER | No | FK → recintos | — | Jaula contada. |
| `fecha` | DATE | No | — | — | Fecha del conteo. |
| `contados_m` | INTEGER | No | — | ≥ 0 | Machos contados físicamente. |
| `contados_h` | INTEGER | No | — | ≥ 0 | Hembras contadas físicamente. |
| `registrados_m` | INTEGER | No | — | ≥ 0 | Machos registrados en el sistema al momento del conteo. |
| `registrados_h` | INTEGER | No | — | ≥ 0 | Hembras registradas en el sistema al momento del conteo. |
| `observaciones` | TEXT | Sí | — | — | Causa probable de la diferencia (obligatoria si faltan animales). |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |

**`conteo_pesos`** — Peso de cada animal de la muestra de un conteo.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id_conteo` | INTEGER | No | PK, FK → conteos_inventario | Borra en cascada | Conteo al que pertenece la muestra. |
| `orden` | INTEGER | No | PK | > 0 | Número de la muestra. |
| `peso_gramos` | NUMERIC(10,2) | No | — | > 0 | Peso en gramos. |

#### Configuración y auditoría

**`config_alertas`** — Plazos en días que disparan cada tipo de alerta, por granja.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | Borra en cascada | Granja a la que pertenece el registro. |
| `tipo` | VARCHAR(50) | No | — | — | Tipo de alerta (parto, destete, pesaje…). |
| `dias` | INTEGER | No | — | Defecto: 0 | Días que deben pasar para disparar la alerta. |
| `activo` | BOOLEAN | Sí | — | Defecto: true | Si la alerta está habilitada. |
| `editado` | BOOLEAN | No | — | Defecto: false | Si un usuario guardó el plazo (no se reemplaza por el valor de fábrica). |

Unicidad compuesta: (`id_granja`, `tipo`).

**`rangos_peso`** — Rango de peso esperado por categoría, por granja.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | Borra en cascada | Granja a la que pertenece el registro. |
| `categoria` | VARCHAR(50) | No | — | — | Tipo de rango: una categoría, *destete* o *default* (el resto). |
| `min_gramos` | INTEGER | No | — | — | Peso mínimo esperado (g). |
| `max_gramos` | INTEGER | No | — | — | Peso máximo esperado (g). |
| `updated_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de la última modificación. |

Unicidad compuesta: (`id_granja`, `categoria`).

**`config_ranking`** — Ponderaciones del ranking de reproductores, por granja.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | Único; Borra en cascada | Granja a la que pertenece el registro. |
| `ponderacion_partos` | NUMERIC(6,2) | Sí | — | Defecto: 20 | Ponderación del número de partos (%). |
| `ponderacion_camada` | NUMERIC(6,2) | Sí | — | Defecto: 25 | Ponderación del tamaño de camada (%). |
| `ponderacion_destete` | NUMERIC(6,2) | Sí | — | Defecto: 20 | Ponderación de crías destetadas (%). |
| `ponderacion_mortalidad` | NUMERIC(6,2) | Sí | — | Defecto: 15 | Ponderación de la mortalidad de crías (%). |
| `ponderacion_peso_nacimiento` | NUMERIC(6,2) | Sí | — | Defecto: 10 | Ponderación del peso al nacer (%). |
| `ponderacion_peso_destete` | NUMERIC(6,2) | Sí | — | Defecto: 10 | Ponderación del peso al destete (%). |
| `ponderacion_prenez_macho` | NUMERIC(6,2) | Sí | — | Defecto: 30 | Ponderación de la tasa de preñez del macho (%). |
| `updated_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de la última modificación. |

**`secuencias_codigo`** — Último número usado por prefijo al generar códigos de animales, por granja.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id_granja` | INTEGER | No | PK, FK → granjas | Borra en cascada | Granja a la que pertenece el registro. |
| `prefijo` | VARCHAR(10) | No | PK | — | Prefijo del código (por ejemplo, UM o UH). |
| `ultimo` | INTEGER | No | — | — | Último número asignado con ese prefijo. |

**`alertas_descarte`** — Alertas que un usuario ocultó del panel (descartadas) y por qué.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_granja` | INTEGER | No | FK → granjas | — | Granja a la que pertenece el registro. |
| `tipo` | VARCHAR(50) | No | — | — | Tipo de alerta ocultada. |
| `id_animal` | INTEGER | Sí | FK → animales | — | Animal al que se refería la alerta. |
| `id_referencia` | INTEGER | Sí | — | — | Registro que originó la alerta (empadre, parto…). |
| `motivo` | TEXT | Sí | — | — | Por qué se ocultó. |
| `created_by` | INTEGER | Sí | FK → usuarios | — | Usuario que creó el registro. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |

**`audit_log`** — Bitácora de auditoría de todas las operaciones de escritura.

| Atributo | Tipo | Nulo | Clave | Restricción / defecto | Descripción |
|--------------------|---------------|------|-----------|-------------------|--------------------------|
| `id` | SERIAL | No | PK | — | Identificador interno autoincremental. |
| `id_usuario` | INTEGER | Sí | FK → usuarios | — | Usuario que realizó la acción. |
| `accion` | VARCHAR(100) | No | — | — | Acción (crear, editar, anular, login, migrar…). |
| `detalle` | TEXT | Sí | — | — | Resumen legible de la operación. |
| `created_at` | TIMESTAMP | Sí | — | Defecto: fecha y hora actual | Fecha y hora de creación. |
| `entidad` | VARCHAR(80) | Sí | — | — | Tipo de registro afectado. |
| `id_entidad` | INTEGER | Sí | — | — | Identificador del registro afectado. |
| `id_granja` | INTEGER | Sí | FK → granjas | — | Granja donde ocurrió. |
| `antes` | JSONB | Sí | — | — | Copia del registro antes del cambio (JSONB). |
| `despues` | JSONB | Sí | — | — | Copia del registro después del cambio (JSONB). |

<!-- diccionario:fin -->

## 7. Dimensionamiento

### 7.1. Línea base: datos reales de la unidad

El dimensionamiento parte de los registros de la propia unidad (planillas de inventario e individuales):

| Indicador | 2025 | 2026 (enero–julio) |
|------------------------------|------------|--------------------|
| Nacimientos | 929 | 949 (≈ 1 630 proyectados al año) |
| Bajas por mortalidad | 352 | 238 |
| Ventas (animales) | 327 | 633 |
| Población al cierre | 494 | 572 (a julio) |
| Reproductoras / reproductores | ≈ 245 / ≈ 43 | — |
| Histórico en planillas | 396 fichas de hembras y 806 ciclos registrados (629 camadas con crías; el resto, vacías y abortos) | — |

### 7.2. Estimación por tabla (una granja, por año)

Supuestos: 1 630 nacimientos al año, camadas de 2,5 crías en promedio (≈ 650 partos), pesaje mensual de la población (≈ 500 animales), unos tres traslados por animal, conteo mensual de 95 jaulas y auditoría de cada operación de escritura. El tamaño por fila incluye la cabecera de PostgreSQL (≈ 24 bytes).

| Tabla | Registros / año | Tamaño por fila | Volumen / año |
|--------------------|------------|----------|----------|
| animales | 1 630 | 180 B | 0,29 MB |
| partos / destetes | 650 / 650 | 90 B | 0,12 MB |
| parto_pesos / destete_pesos | 1 630 / 1 630 | 50 B | 0,16 MB |
| empadres / empadre_hembras | 110 / 650 | 110 B / 50 B | 0,04 MB |
| pesajes | 6 000 | 70 B | 0,42 MB |
| movimientos | 5 000 | 110 B | 0,55 MB |
| tratamientos | 300 | 250 B | 0,08 MB |
| mortalidades | 350 | 180 B | 0,06 MB |
| ventas | 1 000 | 200 B | 0,20 MB |
| venta_animales / mortalidad_animales | 1 350 | 60 B | 0,08 MB |
| conteos_inventario | 1 140 | 90 B | 0,10 MB |
| conteo_pesos | 3 420 | 50 B | 0,17 MB |
| animal_particularidades | 500 | 120 B | 0,06 MB |
| audit_log | ≈ 17 000 | 1 200 B (incluye JSON) | 20,40 MB |
| Catálogos y configuración | < 200 | — | < 0,05 MB |
| **Total de datos** | **≈ 43 000** | | **≈ 22,8 MB** |

### 7.3. Crecimiento

| Escenario | Año 1 | Año 3 | Año 5 |
|--------------------------------------|----------|----------|----------|
| Base: 1 granja (datos + 30 % de índices) | 30 MB | 89 MB | 148 MB |
| Expansión: 3 granjas o especies | 89 MB | 267 MB | 445 MB |

La tabla `audit_log` concentra cerca del 90 % del volumen, porque guarda el antes y el después de cada cambio. Es la única que justificaría, a futuro, archivar los años cerrados.

### 7.4. Conclusión

Incluso en el escenario de expansión, la base no supera los 0,5 GB en cinco años, un volumen pequeño para PostgreSQL. Cualquier servidor universitario con 2 GB de RAM y 10 GB libres en disco es suficiente; el respaldo diario completo ocupa pocos megabytes y tarda segundos. No se necesita particionado, réplicas ni almacenamiento externo.

## 8. Estrategias de respaldo y seguridad

### 8.1. Política de respaldo

El respaldo está implementado en el backend con el comando `npm run db:backup`, que usa la herramienta estándar de PostgreSQL. Cada ejecución genera una copia, la verifica y aplica la política de retención:

| Aspecto | Política implementada |
|--------------------|----------------------------------------------------------|
| Herramienta | `pg_dump` en formato comprimido (`-Fc`), que permite restaurar la base completa o tablas por separado. |
| Verificación | Tras cada copia se comprueba que el archivo no esté vacío y que `pg_restore` pueda leer su contenido; si falla, el comando termina con error. |
| Retención | Se conserva la copia más reciente de cada uno de los últimos 7 días, 4 semanas y 12 meses; las demás se eliminan. Configurable con `BACKUP_KEEP_DAILY`, `BACKUP_KEEP_WEEKLY` y `BACKUP_KEEP_MONTHLY`. |
| Ubicación | Carpeta definida en `BACKUP_DIR`; en producción debe apuntar fuera del servidor de la base de datos (unidad de red o almacenamiento institucional de la UNAS). |
| Seguridad | La contraseña de la base se pasa por variable de entorno, no en la línea de comandos; las copias no se suben al repositorio. |
| Frecuencia | Diaria a las 23:00, programada en el servidor (tabla siguiente), y manual antes de cada actualización del sistema. |
| Objetivos | Pérdida máxima de datos (RPO): 24 horas. Tiempo máximo de recuperación (RTO): 2 horas. |

| Sistema del servidor | Programación diaria |
|----------------------|----------------------------------------------------------|
| Windows | `schtasks /create /tn CuySystemRespaldo /sc daily /st 23:00 /tr "cmd /c cd /d <ruta>\backend && npm run db:backup"` |
| Linux | Línea de `crontab`: `0 23 * * * cd <ruta>/backend && npm run db:backup` |

La restauración se hace con `npm run db:restore -- <archivo> --yes`; sin `--yes` el comando se niega a ejecutar, porque reemplaza los datos actuales. El procedimiento completo se probó restaurando una copia en una base temporal, donde se recuperaron todas las tablas que tenía entonces el esquema.

### 8.2. Recuperación

- **Error de un usuario** (por ejemplo, una venta mal registrada): se anula con motivo o se reactiva el registro; no se restaura la base.
- **Consulta de un valor anterior:** la bitácora conserva el antes y el después de cada cambio.
- **Pérdida de la base o del servidor:** se instala PostgreSQL, se ejecuta `npm run db:migrate` para crear el esquema y se restaura la última copia con `npm run db:restore`.
- **Prueba periódica:** una vez al mes se restaura la última copia en una base aparte para confirmar que sirve.

### 8.3. Protección de datos

| Amenaza | Medida implementada |
|----------------------------|--------------------------------------------------------|
| Robo de contraseñas | Se guardan cifradas con **bcrypt**; nunca en texto plano. |
| Acceso sin autorización | Sesión con token **JWT** que expira; cada petición se valida por rol y por granja (cadena de *guards*). |
| Ver datos de otra granja | Toda consulta se filtra por la granja activa y se verifica que el usuario tenga acceso a ella. |
| Inyección SQL | Todas las consultas usan parámetros (`$1`, `$2`…), nunca texto concatenado. |
| Fuerza bruta | Límite de 100 peticiones cada 15 minutos y 10 intentos de inicio de sesión. |
| Ataques web comunes | Cabeceras de seguridad (Helmet) y CORS restringido al frontend. |
| Exposición de credenciales | Contraseña de la base y clave JWT en variables de entorno, fuera del código. |

### 8.4. Trazabilidad

La tabla `audit_log` registra cada inicio y cierre de sesión, cada creación, edición, anulación y desactivación, y los intentos de un usuario de darse más permisos de los que tiene. La aplicación no ofrece ninguna operación para editar o borrar la bitácora, de modo que siempre puede responderse quién cambió un dato, cuándo y qué valor tenía antes.

## 9. Justificación de la elección

### 9.1. Comparativa SQL vs. NoSQL vs. híbrido

| Criterio | Relacional (PostgreSQL) | NoSQL documental (p. ej. MongoDB) | Híbrido (SQL + NoSQL) |
|----------------------|------------------------|------------------------|------------------------|
| Relaciones del dominio (madre–parto–crías, animal–jaula) | Claves foráneas nativas | Referencias manuales o datos duplicados | Repartidas entre dos motores |
| Operaciones que cambian varias tablas | Transacción ACID única | Limitada; más compleja entre colecciones | Requiere coordinar dos motores |
| Inventario y reportes (agregaciones) | SQL con `JOIN` y `GROUP BY` | Pipelines de agregación más complejos | Posible, con duplicación de datos |
| Datos de estructura variable | `JSONB` cuando se necesita | Natural | Natural |
| Volumen esperado (< 0,5 GB) | Holgado | Holgado | Sobredimensionado |
| Operación y respaldo | Un motor, una copia | Un motor, una copia | Dos motores, dos copias |
| Conocimiento del equipo | Alto (curso de Base de Datos) | Medio | Medio |

### 9.2. Decisión

Se elige el **modelo relacional en PostgreSQL**, usando `JSONB` solo para la bitácora de auditoría. El dominio es estructurado y muy relacionado, la exactitud del inventario depende de transacciones atómicas y el volumen es pequeño; un motor NoSQL no aporta ventajas aquí y un modelo híbrido duplicaría la operación y los respaldos sin necesidad. `JSONB` cubre el único caso de datos de estructura variable dentro del mismo motor.

### 9.3. Riesgos y mejoras previstas

| Riesgo | Mejora prevista |
|------------------------------|--------------------------------------------------|
| El respaldo depende de que se programe en el servidor | Incluir la tarea programada en la instalación (por ejemplo, en el empaquetado con Docker). |
| El esquema se actualiza con un único archivo | Pasar a migraciones versionadas para registrar cada cambio. |
| `alertas_descarte.id_referencia` no tiene clave foránea | Es intencional (apunta a empadres o partos); la aplicación valida el valor. |
| `audit_log` crece más que el resto | Archivar los años cerrados si supera el umbral definido. |
