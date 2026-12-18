# Integración y calidad

## Coherencia entre las tres perspectivas

Las secciones 3, 4 y 5 describen el mismo sistema desde la aplicación, los datos y la interfaz. Esta sección muestra que las tres encajan: cada caso de uso tiene una pantalla, un servicio que aplica sus reglas y unas tablas que lo guardan, y los nombres, las reglas y los formatos son los mismos en las tres capas.

### Trazabilidad de los casos de uso

| Caso de uso | Pantalla (GUI) | Endpoint y servicio (aplicación) | Tablas que escribe (datos) | Pruebas |
|------------------|----------------|----------------------------|--------------------------------|----------------|
| CU-01 Registrar nacimiento y generar camada | `Partos.tsx` | `POST /cuyes/births` → `BirthsService.register` | `partos`, `parto_pesos`, `animales` (crías), `secuencias_codigo`, `pesajes`, `mortalidades` (nacidos muertos), `empadre_hembras` | `partos.integration` (8) |
| CU-02 Registrar empadre y seguimiento | `Empadres.tsx`, `Reproductoras.tsx` | `POST /cuyes/breedings` → `BreedingsService.createBreeding` | `empadres`, `empadre_hembras`, `pesajes` | `pesos-empadre.integration` (9), `resultado-ciclo.integration` (3) |
| CU-03 Gestionar y registrar venta | `Ventas.tsx` | `POST /cuyes/sales` → `SalesService.create` | `ventas`, `venta_animales`, `animales` (baja) | `salidas.integration` (14), `salidas.unit` (6) |
| CU-04 Registrar destete | `Destetes.tsx` | `POST /cuyes/weanings` → `WeaningsService.register` | `destetes`, `destete_pesos`, `animales`, `pesajes` | `destetes.integration` (15), `plazo-destete.integration` (2) |
| CU-05 Registrar atención sanitaria | `Sanidad.tsx` | `POST /treatments` → `TreatmentsService.create` | `tratamientos` | Sin prueba propia (pendiente) |
| CU-06 Toma y conciliación de inventario | `ConteoInventario.tsx`, `Inventario.tsx` | `POST /cuyes/inventory/counts` → `InventoryService.registerCount` | `conteos_inventario`, `conteo_pesos` | `conteos.integration` (2), `consolidado.integration` (4) |
| CU-07 Registrar descarte o mortalidad | `Animales.tsx`, `Mortalidad.tsx` | `PATCH /animals/:id`, `POST /mortality` → `MortalityService.create` | `animales`, `mortalidades`, `mortalidad_animales` | `salidas.integration`, `poblacion.integration` (5) |

Toda escritura deja además una fila en `audit_log`, desde la que se puede anular una venta o una mortalidad.

### Lo que comparten las tres capas

| Elemento | Dominio y datos | Aplicación | Interfaz |
|------------------|------------------------|----------------------------|----------------------------|
| Vocabulario | Glosario (2.3) y nombres de tabla: `empadres`, `destetes`, `mortalidades`. | Servicios y rutas con los mismos nombres: `BreedingsService`, `/cuyes/weanings`. | Pantallas y etiquetas: «Monta / Empadre», «Destetes», «Mortalidad y Bajas». |
| Código del animal | `animales.codigo` y `codigo_norm` únicos por granja; `secuencias_codigo` guarda el último número por prefijo. | `NormalizedCode` valida y normaliza; `siguienteCodigo()` asigna UM o UH dentro de la transacción del parto. | `CodigoAsignado` muestra el código antes de guardar y los buscadores comparan el código normalizado. |
| Fechas | Columnas `date`, sin hora. | `PastDate` y los servicios rechazan fechas futuras; el día se calcula en la hora de Lima (`hoy.kernel.ts`). | `<input type="date">` en ISO, `hoyLocal()` para el día por defecto y `fechaCorta()` para mostrar dd/mm/aaaa. |
| Capacidad de la jaula | `recintos.capacidad_maxima`. | 409 con `requiere_confirmacion: 'capacidad'` y la ocupación actual. | Diálogo de confirmación con la ocupación; el panel colorea cada jaula según su ocupación. |
| Errores | Restricciones `CHECK`, `UNIQUE` y claves foráneas. | `ServiceResult` con `error` y `campo`; las violaciones de unicidad se traducen a 409. | Mensaje sobre el formulario y campo marcado con `aria-invalid` (`lib/campoConError.ts`). |
| Salida de un animal | `venta_animales` y `mortalidad_animales` guardan cómo estaba cada animal. | `dischargeAnimals()` y `restoreAnimals()`: un solo lugar cambia el estado y permite anular. | Ventas y mortalidad usan el mismo selector de animales activos; la anulación se hace desde Auditoría. |
| Permisos | `usuarios.rol` (cinco valores) y `usuario_granjas`. | `@FarmScope()` y `@Roles(...PERMISOS.<acción>)` con `RolesGuard`; el backend es la autoridad. | La misma tabla `PERMISOS` decide qué rutas, tarjetas y botones ve cada rol (5.2). |
| Estilo visual | — | — | Tema de `lib/ui.ts`, igual a las variables del archivo de Figma (5.3 y 5.4). |

### Matriz de permisos por rol

Los permisos se definen una sola vez por lado, en `backend/src/shared/auth/permisos.ts` y `frontend/src/lib/permisos.ts`, como una lista de acciones con los roles que pueden ejecutarlas. Cada endpoint declara su acción con `@Roles(...PERMISOS.<acción>)`, y la interfaz usa la misma tabla para mostrar u ocultar rutas, tarjetas, formularios y botones. Todo lo operativo se limita además a las granjas asignadas al usuario.

Leyenda: **C** crear, **L** leer, **E** editar, **X** desactivar o anular, **–** sin acceso.

| Funcionalidad | Superadmin | Admin | Encargado | Supervisor | Auxiliar |
|-------------------------------|------|------|------|------|------|
| Animales y reproductores | – | C L E X | C L E X | L | L |
| Empadre, parto y destete | – | C L E X | C L E X | L | L |
| Pesaje | – | C L E | C L E | L | C L |
| Sanidad y tratamientos | – | C L E | C L E | L | C L |
| Traslados entre jaulas | – | C L E | C L E | L | C L |
| Transferencias entre granjas | – | C L | C L | C L | – |
| Mortalidad | – | C L | C L | L | L |
| Ventas | – | C L | C L | L | – |
| Inventario y resumen mensual | – | L | L | L | L |
| Conteo físico de inventario | – | C L | C L | L | L |
| Consolidado institucional | – | L | – | L | – |
| Exportación a Excel | – | L | L | L | – |
| Alertas y ranking (ver y atender) | – | L E | L E | L | L |
| Configuración de plazos, ranking y rangos | – | E | – | – | – |
| Razas y categorías | – | C L E X | L | L | L |
| Áreas y jaulas | – | C L E X | L | L | L |
| Auditoría (ver y anular ventas o mortalidad) | – | L X | – | – | – |
| Granjas | C L E X | L | – | – | – |
| Cuentas de admin | C L E X | – | – | – | – |
| Cuentas operativas y su alcance | C L E X | C L E X (las que administra) | – | – | – |

El superadmin administra cuentas y granjas y no entra a la operación: el backend le responde 403 en cualquier otra ruta (`SuperadminScopeGuard`). Dos pruebas mantienen la matriz: `permisos.test.mjs` comprueba que la tabla del frontend es igual a la del backend, y `permisos.integration` llama a cada ruta de la API con los cinco roles y exige 403 exactamente donde el rol no tiene permiso.

### Una regla atravesando las tres capas

La regla «la fecha de un evento no puede ser futura» muestra cómo cooperan las capas sin repetirse sin control:

1. **Interfaz:** el campo es `<input type="date">` y propone el día de hoy en la hora local (`hoyLocal()`), no en UTC. Así se evita el error más probable.
2. **Aplicación:** el servicio vuelve a validar con `esFechaFutura()` o `PastDate`, porque la API también puede usarse sin la interfaz. Si falla, responde 400 con `campo: 'fecha'`.
3. **Datos:** la columna es `date` y no guarda hora, de modo que el día registrado no depende de la zona horaria del servidor.
4. **Interfaz otra vez:** el mensaje del servidor se muestra tal cual y el campo `fecha` queda marcado y con el foco.

## Evaluación de atributos de calidad (ISO/IEC 25010)

La evaluación sigue el modelo de calidad del producto de ISO/IEC 25010:2023. Para cada característica se indica qué decisión de diseño la sostiene, qué evidencia hay en el sistema y qué queda por mejorar. Las mediciones de desempeño se tomaron sobre la instalación con Docker Compose de la sección 4, en una laptop con Intel Core i5-12450H y 16 GB de RAM.

| Característica | Decisión de diseño | Evidencia | Valoración y pendientes |
|------------------|------------------------------|--------------------------------|------------------------------|
| **Adecuación funcional** | Reglas zootécnicas en el dominio y los servicios: gestación de 67 días, destete a 15 días, edad mínima de empadre, tope de 6 partos, comprobante único. | 161 pruebas del backend: 47 unitarias (servicios con repositorios falsos y chequeos estáticos de permisos) y 114 de integración contra PostgreSQL. Los siete casos de uso tienen pantalla y endpoint, y seis tienen pruebas automatizadas. | **Alta.** Las reglas de 2.2 están implementadas. Pendiente: pruebas de sanidad (CU-05) y mover reglas de los servicios a entidades (3.6). |
| **Eficiencia de desempeño** | Monolito sin llamadas de red internas, consultas con índices, caché de lecturas de 30 s en el cliente. | Tiempo de respuesta de la API medido con 30 peticiones por endpoint: listar animales p50 = 13 ms, p95 = 25 ms; alertas p95 = 25 ms; resumen mensual p95 = 27 ms; reporte Excel de hembras p95 = 36 ms. | **Suficiente** para una granja. Las mediciones se hicieron con datos de demostración (21 animales). Pendiente: repetirlas con el volumen de un año estimado en 4.5. |
| **Compatibilidad** | API REST con JSON y OpenAPI; reportes `.xlsx`. | Swagger en `/api-docs` (en desarrollo); el Anexo A se genera desde el OpenAPI real; los Excel abren en Excel y LibreOffice. | **Alta.** Otro cliente podría usar la misma API. |
| **Capacidad de interacción** (usabilidad) | Gestalt y Nielsen aplicados (5.1), componentes únicos para campos, filtros y diálogos, WCAG 2.1 AA (5.5). | Los 7 hallazgos de la auditoría se corrigieron; contraste verificado por una prueba automática; formularios con etiqueta en todos los campos (prueba de #60). | **Alta.** Pendiente: pruebas con usuarios reales de la unidad. |
| **Fiabilidad** | Transacciones ACID en el repositorio; bloqueo de filas en ventas y mortalidad; respaldo diario verificado. | Pruebas que comprueban que una operación fallida no deja nada guardado («si el parto falla, tampoco queda la mortalidad») y que dos ventas simultáneas del mismo animal no se guardan ambas. Respaldos diarios, semanales y mensuales con restauración documentada. | **Alta.** Pendiente: escribir la auditoría dentro de la misma transacción (3.5). |
| **Seguridad** | JWT, bcrypt, roles, aislamiento por granja, Helmet, CORS, límite de intentos de inicio de sesión y SQL parametrizado. | La cadena de guards rechaza con 401 o 403 antes del controlador; prueba de ids de ruta (`ids-de-ruta.integration`); cada escritura queda en `audit_log` con valores anterior y nuevo. | **Alta.** Una sola matriz de permisos, igual en backend y frontend (una prueba falla si difieren), y una prueba que llama a cada endpoint con los cinco roles y exige el 403 donde corresponde. Una cuenta desactivada o con el rol cambiado pierde el acceso en la siguiente petición, y la auditoría no guarda hashes de contraseña (`seguridad.integration`). |
| **Mantenibilidad** | Monolito modular con Clean Architecture; un puerto por agregado. | La capa de aplicación no importa Prisma ni la infraestructura, y el dominio no depende de NestJS. `cuyes` usa de `platform` solo un módulo y una constante de dominio. Tamaño por capa: dominio 487 líneas, aplicación 4 526, infraestructura 3 669, presentación 2 014. CI ejecuta pruebas, tipos y Docker en cada PR. | **Alta.** Pendiente: tipar los puertos (hoy `any`) y dividir componentes grandes como `Layout.tsx` (962 líneas) y `Dashboard.tsx` (790). |
| **Flexibilidad** (portabilidad) | Configuración por variables de entorno; esquema SQL idempotente; contenedores. | El mismo `docker compose up -d` levanta el sistema en Windows y Linux; la migración se aplicó varias veces sobre la misma base sin cambios (#72). Las reglas de área por especie se extienden sin modificar `platform`. | **Alta.** Pendiente: una segunda especie para validar en la práctica la extensión por módulo. |
| **Protección** (*safety*) | No borra datos: bajas lógicas, anulaciones con motivo y confirmación explícita antes de superar la capacidad de una jaula. | Las salidas guardan cómo estaba cada animal para poder anularlas; las acciones destructivas usan un botón rojo y piden confirmación. | **Adecuada** para el riesgo del sistema, que no controla equipos ni pone en peligro a personas o animales. |

## Prueba de concepto funcional

La prueba de concepto es el caso de uso **CU-01 Registrar nacimiento y generar camada**, porque atraviesa todas las capas y varias tablas en una sola operación:

| Capa | Qué hace en CU-01 | Dónde |
|------------------|------------------------------------------|--------------------------------|
| Presentación (frontend) | Formulario con hembra, fecha, crías vivas y muertas y pesos; valida que haya al menos una cría y muestra el error del servidor en el campo. | `frontend/src/views/Partos.tsx` |
| Presentación (API) | Recibe la petición ya autorizada por los guards y delega en el servicio. | `cuyes/presentation/http/births.controller.ts` |
| Aplicación | Valida fecha, cantidades y pesos; comprueba que la hembra esté activa; registra la auditoría. | `cuyes/application/births.service.ts` |
| Dominio | Contrato del repositorio y reglas de código y fecha. | `cuyes/domain/ports/births.repository.port.ts` |
| Infraestructura | En una transacción: parto, pesos, resultado del empadre, categoría de la madre, mortalidad neonatal y una fila en `animales` por cría, con su código. | `cuyes/infrastructure/persistence/births.repository.ts` |
| Datos | `partos`, `parto_pesos`, `animales`, `secuencias_codigo`, `pesajes`, `mortalidades`, `empadre_hembras`, `audit_log`. | `backend/database/schema.sql` |

**Cómo ejecutarla:**

1. Levantar el sistema con `docker compose up -d` (README del repositorio) y entrar con `encargado@unas.edu.pe`.
2. En *Eventos → Partos y Camadas*, elegir una hembra activa, la fecha, las crías y sus pesos, y pulsar «Registrar parto».
3. Ver el parto en la lista, las crías con códigos UM o UH en *Animales*, el nacimiento en el panel y la operación en *Auditoría*.

**Pruebas automatizadas que la respaldan** (`backend/test/partos.integration.test.ts`, ocho casos): cada peso queda en su cría; un peso que no es mayor que cero responde 400 y no guarda el parto; los nacidos muertos crean su mortalidad y el balance cuadra; todos los reportes cuentan los nacimientos igual; si el parto falla, tampoco queda la mortalidad. En el frontend, `test/hallazgos-gui.test.mjs` comprueba que el formulario nombra sus campos y marca el que rechaza el servidor.

**Verificación de roles y resultados de las pruebas.** Con el sistema levantado en Docker se comprobó cada rol en el navegador: el encargado llega a su panel si intenta abrir Usuarios o Auditoría, el admin llega a su panel si intenta abrir Granjas, y el superadmin llega a Usuarios si intenta abrir el panel (capturas en `entrega_03/capturas/navegador-*.png`). El backend responde 403 a cada rol sin permiso: `permisos.integration.test.ts` recorre todas las rutas de la API y falla si alguna responde distinto de lo que indica la matriz de permisos. La suite completa pasa: **153 de 153 pruebas del backend** y **35 de 35 del frontend**, con el detalle por suite en `entrega_04/capturas/evidencia-pruebas-backend-por-suite.png` y `entrega_04/capturas/evidencia-pruebas-frontend-por-suite.png`.

![Superadmin: el menú se limita a Usuarios y Granjas](entrega_03/capturas/navegador-superadmin-usuarios.png)

![Admin: panel de la granja con sus módulos](entrega_03/capturas/navegador-admin-dashboard.png)

![Encargado: panel operativo, sin Usuarios ni Auditoría](entrega_03/capturas/navegador-encargado-dashboard.png)

![Admin que abre Granjas: redirigido a su panel](entrega_03/capturas/navegador-admin-redirige-granjas.png)

![Superadmin que abre el panel: redirigido a Usuarios](entrega_03/capturas/navegador-superadmin-redirige-dashboard.png)

![Resultado de la suite del backend: 153 de 153 pruebas](entrega_04/capturas/evidencia-pruebas-backend-resumen-total.png)

![Resultado de la suite del frontend: 35 de 35 pruebas](entrega_04/capturas/evidencia-pruebas-frontend-resumen-total.png)

Las secuencias de la sección 3.5 muestran esta misma operación y otras dos (empadre y venta) objeto por objeto.

## Cobertura de normalización y permisos

Las pruebas de normalización del modelo (issue #67) y de permisos por rol (issue #70) forman parte de las suites de integración del backend y de la suite del frontend. La tabla resume qué verifica cada archivo.

| Archivo de prueba | Pruebas | Qué verifica |
|------------------|---------|--------------|
| `normalizacion-a.integration.test.ts` | 2 | Una base nueva ya tiene la forma normalizada, y una base antigua se migra sin perder datos y la migración se puede repetir. |
| `normalizacion-bcd.integration.test.ts` | 8 | Una base anterior queda con la misma forma, sin restricciones duplicadas; repetir la migración no cambia nada; cierre de empadre y pesos; pesos de crías y muestras; las tablas renombradas conservan sus datos. |
| `permisos.integration.test.ts` | 2 | Todas las rutas del recorrido existen, y cada ruta responde 403 a los roles que no tienen permiso. |
| `permisos.unit.test.ts` | 6 | La matriz de permisos por rol en el backend. |
| `seguridad.integration.test.ts` | 8 | La auditoría no guarda el hash de contraseñas; una cuenta desactivada o con otro rol pierde el acceso con su token anterior; el admin solo gestiona las cuentas de su granja; sin acceso a ventas, esa fase no aparece en los resúmenes. |
| `frontend/test/permisos.test.mjs` | 5 | Las rutas que cada rol puede abrir en la interfaz. |

Las pruebas existentes cubren los escenarios revisados en la issue #70, así que no se agregaron archivos de prueba nuevos.
