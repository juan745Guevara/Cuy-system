# Diseño de aplicación

## Arquitectura de software

### Estilo elegido

**Monolito modular con Clean Architecture en cada módulo**, desplegado como **cliente-servidor de tres niveles**.

| Nivel | Estilo | Decisión |
|------------|-------------------|--------------------------------------------------------|
| Sistema | Cliente-servidor | Frontend Next.js 15 ↔ API REST NestJS 12 (`/api/v1`, JSON) ↔ PostgreSQL. |
| Backend | Monolito modular | Una unidad de despliegue con los módulos `platform`, `cuyes` y `shared`. |
| Módulo | Clean Architecture | Capas `presentation` → `application` → `domain` ← `infrastructure`; las dependencias apuntan al dominio. |

| Módulo | Responsabilidad |
|------------|--------------------------------------------------------|
| `platform` | Núcleo común a cualquier especie: autenticación, usuarios, granjas, especies, áreas, jaulas, animales, pesajes, sanidad, mortalidad y auditoría. |
| `cuyes` | Reglas de la especie: catálogos, empadres, partos, destetes, movimientos, ventas, inventario, alertas, ranking y reportes Excel. |
| `shared` | Núcleo compartido: acceso a datos, guards, decoradores, auditoría y reglas de área por especie. |

Cada petición protegida lleva el token (`Authorization: Bearer`) y el contexto de trabajo (`x-farm-id`, `x-species-id`). Dentro de cada módulo, los controladores validan y delegan; los servicios aplican el caso de uso; el dominio define reglas y **puertos**; y la infraestructura implementa esos puertos con Prisma o SQL. La unión puerto–implementación se resuelve en un solo lugar (`*.providers.ts`) con la inyección de dependencias de NestJS.

### Justificación

- **Monolito y no microservicios:** el sistema atiende a una unidad universitaria con un equipo pequeño. Operaciones como parto con alta de crías, destete con traslado o venta con baja de inventario tocan varias tablas y se resuelven con una transacción ACID local, sin coordinación distribuida.
- **Clean Architecture por módulo:** aísla las reglas zootécnicas (67 días de gestación, capacidad de jaulas, comprobante único) de la base de datos y del framework, y permite probar los casos de uso con repositorios falsos.
- **Módulo por especie:** una nueva especie se añade como módulo que reutiliza `platform` sin modificarlo.

| Alternativa | Ventaja | Motivo de descarte |
|--------------------|------------------------------|--------------------------------------------|
| Monolito en capas | Rápido de iniciar. | Mezcla lo común con lo propio de la especie; difícil de extender y probar. |
| Microservicios | Escalado independiente. | Sobrecarga operativa y pérdida de consistencia inmediata en inventario y partos. |
| Hexagonal sin módulos | Desacopla infraestructura. | No organiza el código por áreas de negocio. |
| **Monolito modular + Clean Architecture** | Cohesión por módulo, transacciones locales, bajo costo. | **Seleccionada.** |

### Atributos de calidad (ISO/IEC 25010)

| Característica | Decisión de diseño | Evidencia en el sistema |
|------------------|--------------------------------------|--------------------------------------------|
| Mantenibilidad | Módulos `platform`, `cuyes`, `shared` con cuatro capas idénticas; casos de uso dependientes de puertos. | Un cambio en reproducción no afecta a usuarios ni granjas; cambiar SQL por Prisma solo tocó la infraestructura. |
| Seguridad | JWT, bcrypt, roles, aislamiento por granja, Helmet, CORS, límite de peticiones, SQL parametrizado y bitácora con valores anterior y nuevo. | Un usuario solo ve sus granjas; cada escritura deja autor, fecha y cambio. |
| Fiabilidad | Transacciones ACID en un solo proceso y borrado lógico con reactivación. | Partos, destetes, ventas y traslados se completan o se revierten por completo. |
| Adecuación funcional | Reglas en el dominio (`NormalizedCode`, `PastDate`, `NewAnimal`) y confirmaciones explícitas. | Se impiden fechas futuras y códigos duplicados; sobrecupo y animales fuera de área piden confirmación. |
| Eficiencia de desempeño | Llamadas en proceso, consultas con índices y un solo backend. | Operaciones resueltas en una petición; infraestructura apta para un servidor universitario. |
| Compatibilidad | API REST JSON documentada con OpenAPI; reportes `.xlsx`. | Otro cliente podría consumir la misma API; los reportes abren en Excel y LibreOffice. |
| Usabilidad | Formularios guiados, mensajes por campo e interfaz adaptable. | Uso en escritorio, tableta y teléfono. |
| Portabilidad | Configuración por variables de entorno y esquema SQL idempotente. | Instalación en cualquier servidor con Node.js y PostgreSQL sin cambiar código. |

### Compromisos aceptados

| Compromiso aceptado | Impacto | Mejora prevista |
|--------------------|------------------------------|--------------------------------------------|
| Un único despliegue para todo el backend | No se escala un módulo por separado. | Suficiente para la carga esperada; las fronteras permiten extraer un módulo si fuera necesario. |
| Puertos con firmas genéricas (`any`) | Menor verificación de tipos. | Tipar los puertos con los contratos del Anexo A. |
| Pocas entidades de dominio | Algunas reglas viven en los servicios. | Moverlas a entidades (por ejemplo, `Jaula.puedeRecibir(n)`). |
| Servicios que devuelven códigos HTTP | La capa de aplicación conoce la web. | Errores de dominio y un filtro de excepciones en presentación. |
| `cuyes` consulta tablas de `platform` | Acoplamiento a nivel de base de datos. | Consumir los servicios públicos de `platform`. |
| Más pruebas de integración que unitarias (104 de 145) | Las de integración necesitan PostgreSQL y son más lentas; las unitarias (41) ya prueban servicios con repositorios falsos, pero no cubren todos los casos de uso. | Extender las pruebas unitarias con puertos falsos a todos los casos de uso. |

## Diagrama de paquetes

Las flechas indican "depende de".

```mermaid {caption="Paquetes del frontend y sus dependencias"}
flowchart TB
    subgraph FE["frontend · Next.js 15"]
        direction TB
        app["app<br/>(rutas App Router)"]
        views["views<br/>(pantallas)"]
        components["components<br/>(Layout, FormModal, RoleGate)"]
        context["context<br/>(AuthContext)"]
        lib["lib<br/>(api, ui, roles, areas, navigation)"]
        types["types<br/>(TypeScript)"]
        app --> views
        app --> components
        views --> components
        views --> context
        views --> lib
        components --> lib
        context --> lib
        views --> types
        context --> types
    end
```

```mermaid {caption="Paquetes del backend y dependencias entre módulos"}
flowchart TB
    subgraph BE["backend · NestJS 12"]
        direction TB
        appmodule["app.module<br/>(composición raíz)"]
        cuyes["cuyes<br/>(módulo de especie)"]
        platform["platform<br/>(núcleo común)"]
        shared["shared<br/>(shared kernel)"]
        appmodule --> cuyes
        appmodule --> platform
        appmodule --> shared
        cuyes --> platform
        cuyes --> shared
        platform --> shared
    end

    FE["frontend"] -. "HTTP/JSON · /api/v1" .-> appmodule
```

```mermaid {caption="Estructura interna de un módulo del backend"}
flowchart TB
    subgraph MOD["platform / cuyes"]
        direction TB
        providers["*.module · *.providers · *.tokens<br/>(composición e inyección)"]
        presentation["presentation.http<br/>Controladores REST"]
        application["application<br/>Servicios (casos de uso)"]
        domain["domain<br/>entities · value-objects · errors · ports"]
        infrastructure["infrastructure.persistence<br/>Repositorios (Prisma / SQL)"]
        providers --> presentation
        providers --> application
        providers --> infrastructure
        presentation --> application
        application --> domain
        infrastructure -- "implementa puertos" --> domain
    end
```

| Paquete | Contenido |
|--------------------|--------------------------------------------------------|
| `frontend/app`, `views` | Rutas (login, selección de granja, páginas protegidas) y pantallas de cada módulo. |
| `frontend/components`, `context`, `lib` | `Layout`, `FormModal`, `RoleGate`; sesión y granja activa (`AuthContext`); cliente HTTP y tema visual. |
| `*/presentation/http` | Controladores REST: traducen HTTP y delegan. |
| `*/application` | Servicios con los casos de uso. |
| `*/domain` | Entidades (`NewAnimal`), objetos de valor (`NormalizedCode`, `PastDate`), errores y puertos. |
| `*/infrastructure/persistence` | Repositorios que implementan los puertos. |
| `shared` | Guards, decoradores, `PrismaService`, `SqlBridge`, `AuditLogService`, reglas de área. |

**Reglas de dependencia:** el dominio no importa NestJS ni Prisma; `application` depende de `domain`, nunca de `infrastructure`; `cuyes` puede depender de `platform`, nunca a la inversa; `shared` no depende de ningún módulo de negocio.

## Diagrama de componentes

```mermaid {caption="Componentes de presentación"}
flowchart TB
    subgraph CLIENTE["Equipo del usuario"]
        browser["Navegador web<br/>(Chrome, Edge, Firefox)"]
    end

    subgraph SFE["Servidor Frontend · Node.js · puerto 3000"]
        direction TB
        next["Aplicación Next.js 15<br/>(React 18, App Router)"]
        apiClient["Cliente HTTP<br/>(axios + interceptor JWT / x-farm-id / x-species-id)"]
        next --> apiClient
    end

    browser -- "HTTPS (HTML/JS)" --> next
    apiClient -- "REST JSON /api/v1 · Bearer JWT" --> API
    API["Servidor API · NestJS<br/>(puerto 3001)"]
    API -->|"archivo .xlsx"| download["Descarga del reporte"]
```

```mermaid {caption="Componentes del servidor de API y base de datos"}
flowchart TB
    API["Servidor API · NestJS · puerto 3001"]
    pipeline["Pipeline HTTP<br/>Helmet · CORS · Throttler · ValidationPipe"]
    security["Seguridad<br/>JwtAuthGuard · LoadUserFarmsGuard · FarmAccessGuard<br/>SpeciesGuard · RolesGuard · SuperadminScopeGuard"]
    platformC["Modulo Platform<br/>auth · users · farms · species · areas · recintos<br/>animals · weighings · treatments · mortality · audit"]
    cuyesC["Modulo Cuyes<br/>catalogs · breedings · births · weanings · movements<br/>sales · inventory · alerts · ranking · reports"]
    sharedC["Shared Kernel<br/>PrismaService · SqlBridge · AuditLogService · AreaRules"]
    swagger["Swagger UI<br/>/api-docs (desarrollo)"]
    excel["Generador Excel<br/>(exceljs)"]
    pg[("PostgreSQL<br/>esquema cuy-system")]

    API --> pipeline
    pipeline --> security
    security --> platformC
    security --> cuyesC
    cuyesC --> platformC
    platformC --> sharedC
    cuyesC --> sharedC
    cuyesC --> excel
    sharedC -- "TCP · Prisma Client / pg" --> pg
    swagger -.-> security
```

| Componente | Responsabilidad | Interfaz que ofrece |
|------------------|--------------------------------------------|------------------------------|
| Aplicación Next.js | Pantallas, rutas, control de roles en el cliente y sesión. | Web en el puerto 3000 |
| Cliente HTTP (axios) | Llamadas a la API con token, granja y especie. | `api.get/post/patch/put` |
| Pipeline HTTP | Cabeceras de seguridad, CORS, límite de peticiones y validación de entrada. | — |
| Guards de seguridad | Token, granjas del usuario, acceso a la granja, especie y rol. | `@FarmScope()`, `@Roles()` |
| Módulo Platform | Funciones comunes a todas las especies. | `/auth`, `/users`, `/farms`, `/areas`, `/recintos`, `/animals`, … |
| Módulo Cuyes | Procesos productivos y reproductivos. | `/cuyes/*` |
| Shared Kernel | Acceso a datos, auditoría y reglas de área. | `PrismaService`, `SqlBridge`, `AuditLogService` |
| Generador Excel | Reportes `.xlsx` en formato de la unidad. | `GET /cuyes/reports/*` |
| PostgreSQL | Persistencia, transacciones e integridad. | Puerto 5432 |

**Despliegue:** frontend (Node.js, puerto 3000), API (Node.js, puerto 3001) y PostgreSQL (puerto 5432), en una o varias máquinas, configurados por variables de entorno (`DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `NEXT_PUBLIC_API_URL`). La especificación completa de la API está en el Anexo A.

## Diagrama de clases de diseño

El primer diagrama muestra las clases que participan en los tres casos de uso principales (CU-01 parto, CU-02 empadre y CU-03 venta). El segundo, las clases del dominio y del núcleo compartido que usan: servicios y repositorios reciben `CuyesDepsService` para acceder a la base de datos, la auditoría y las reglas de área, dependencia que se omite en el primero para que se lea. Todos los casos de uso del backend siguen la misma estructura, así que las demás clases (destetes, movimientos, inventario, etc.) se omiten por legibilidad; el Anexo B lista todos los puertos con su implementación. Los métodos son los del código; se omiten los auxiliares privados que solo validan.

Convenciones: `<<abstract>>` es el puerto (clase abstracta del dominio); la flecha con triángulo hueco indica herencia; la línea discontinua con triángulo, implementación de una interfaz; la línea discontinua con punta abierta, dependencia; el rombo, que un objeto contiene a otro.

```mermaid {caption="Clases de diseño de los casos de uso CU-01 a CU-03"}
%%{init: {"themeVariables": {"fontSize": "16px"}}}%%
classDiagram
    direction LR
    class BirthsController {
        -service: BirthsService
        +list(farmId) Promise~Parto[]~
        +register(farmId, user, body) Promise~Parto~
    }
    class BreedingsController {
        -service: BreedingsService
        +createBreeding(farmId, user, body) Promise~Empadre~
        +updateFemaleResult(farmId, user, id, idHembra, body)
        +closeBreeding(farmId, user, id, body)
    }
    class SalesController {
        -service: SalesService
        +create(farmId, user, body) Promise~Venta~
        +sellDiscards(farmId, user, body) Promise~Venta[]~
    }
    class BirthsService {
        -repository: BirthsRepositoryPort
        -cuyesDeps: CuyesDepsService
        +register(farmId, userId, body) ServiceResult
        +list(farmId) ServiceResult
    }
    class BreedingsService {
        -repository: BreedingsRepositoryPort
        -cuyesDeps: CuyesDepsService
        +createBreeding(farmId, userId, body) ServiceResult
        +updateFemaleBreedingResult(...) ServiceResult
        +closeBreeding(farmId, userId, empadreId, body) ServiceResult
    }
    class SalesService {
        -repository: SalesRepositoryPort
        -cuyesDeps: CuyesDepsService
        +create(farmId, userId, body) ServiceResult
        +sellDiscards(farmId, userId, body) ServiceResult
    }
    class BirthsRepositoryPort {
        <<abstract>>
        +findActiveFemale(farmId, idHembra)*
        +createBirth(farmId, userId, data)*
        +listBirths(farmId)*
    }
    class BreedingsRepositoryPort {
        <<abstract>>
        +findAnimal(farmId, id, sexo)*
        +getConfigDays(farmId, clave)*
        +getBirthsByFemale(idHembra)*
        +getLastBirthDate(idHembra)*
        +createBreeding(datos)*
    }
    class SalesRepositoryPort {
        <<abstract>>
        +create(farmId, userId, data)*
        +sellDiscards(datos)*
        +list(farmId)*
    }
    class BirthsRepository {
        +findActiveFemale(farmId, idHembra)
        +createBirth(farmId, userId, data)
        +listBirths(farmId)
    }
    class BreedingsRepository
    class SalesRepository {
        -comprobanteEnUso(client, comprobante)
        +create(farmId, userId, data)
        +sellDiscards(datos)
    }

    BirthsController ..> BirthsService
    BreedingsController ..> BreedingsService
    SalesController ..> SalesService
    BirthsService ..> BirthsRepositoryPort
    BreedingsService ..> BreedingsRepositoryPort
    SalesService ..> SalesRepositoryPort
    BirthsRepository --|> BirthsRepositoryPort
    BreedingsRepository --|> BreedingsRepositoryPort
    SalesRepository --|> SalesRepositoryPort
```

```mermaid {caption="Clases del dominio y del núcleo compartido"}
%%{init: {"themeVariables": {"fontSize": "16px"}}}%%
classDiagram
    direction LR
    class NewAnimal {
        +code: NormalizedCode
        +sex: Sex
        +cageId: number
        +birthDate: PastDate
        +confirmCapacity: boolean
        -NewAnimal(...)
        +register(body)$ NewAnimal
    }
    class NormalizedCode {
        +original: string
        +normalized: string
        +create(raw)$ NormalizedCode
        +normalize(raw)$ string
    }
    class PastDate {
        +isoDate: string
        +createOptional(raw, campo, etiqueta)$ PastDate
    }
    class DomainValidationError {
        +field: string
    }
    class AreaRulesPort {
        <<interface>>
        +normalizePurpose(p)
        +getPurposes() string[]
        +animalMatchesArea(animal, proposito) boolean
        +isAnimalOutOfArea(animal, proposito) boolean
    }
    class cuyesAreaRules {
        <<object>>
    }
    class NoOpAreaRules {
        <<object>>
    }
    class AreaRulesRegistry {
        -bySpecies: Map
        +register(especie, reglas)
        +forSpecies(especie) AreaRulesPort
    }
    class CuyesDepsService {
        -shared: SharedDepsService
        +toDeps() Deps
    }
    class SharedDepsService {
        +prisma: PrismaService
        +db: SqlBridge
        +audit: AuditLogService
        +areaRules: AreaRulesPort
        +toDeps() Deps
    }
    class SqlBridge {
        <<interface>>
        +query(sql, params) Promise~Rows~
        +connect() Promise~Client~
    }
    class PrismaService
    class AuditLogService {
        -prisma: PrismaService
        +write(params) Promise~void~
    }
    class ServiceResult {
        +ok: boolean
        +status: number
        +data: T
        +error: string
    }

    NewAnimal *-- NormalizedCode
    NewAnimal *-- PastDate
    NewAnimal ..> DomainValidationError : lanza
    NormalizedCode ..> DomainValidationError : lanza
    PastDate ..> DomainValidationError : lanza
    cuyesAreaRules ..|> AreaRulesPort
    NoOpAreaRules ..|> AreaRulesPort
    AreaRulesRegistry o-- AreaRulesPort
    CuyesDepsService ..> SharedDepsService
    CuyesDepsService ..> cuyesAreaRules : agrega
    SharedDepsService *-- SqlBridge
    SharedDepsService o-- AuditLogService
    SharedDepsService o-- AreaRulesPort
    SqlBridge ..> PrismaService : adapta
    AuditLogService ..> PrismaService
```

| Clase o grupo | Capa | Responsabilidad |
|------------------|--------------|--------------------------------------------------------|
| `*Controller` | Presentación | Recibir la petición HTTP ya autorizada, leer la granja (`@FarmId()`) y el usuario (`@CurrentUser()`), delegar en el servicio y traducir su `ServiceResult` a una respuesta o a un error HTTP (`unwrapServiceResult`). |
| `*Service` | Aplicación | Un caso de uso por método: validar la entrada, aplicar las reglas del negocio, pedir los datos al puerto y registrar la auditoría. |
| `*RepositoryPort` | Dominio | Contrato de acceso a datos del agregado. Es una clase abstracta para que NestJS la use como token de inyección. |
| `*Repository` | Infraestructura | Implementa el puerto con SQL parametrizado sobre `SqlBridge` o con Prisma, dentro de una transacción cuando la operación toca varias tablas. |
| `NewAnimal`, `NormalizedCode`, `PastDate` | Dominio | Objetos que solo pueden crearse válidos: si un dato no cumple la regla, el método de creación lanza `DomainValidationError` con el campo afectado. |
| `AreaRulesPort` y sus implementaciones | Dominio compartido | Reglas de qué animal puede estar en qué área; cada especie aporta las suyas. |
| `SharedDepsService`, `CuyesDepsService` | Núcleo compartido | Entregar a servicios y repositorios las dependencias comunes: base de datos, auditoría y reglas de área. |
| `AuditLogService` | Núcleo compartido | Escribir en `audit_log` quién hizo qué, sobre qué registro y con qué valores antes y después. |
| `ServiceResult` | Núcleo compartido | Resultado de un caso de uso: éxito con datos o error con mensaje, código y el campo que lo causó. |

## Diagramas de secuencia

Se presentan los tres casos de uso principales de la sección 2.2. En los tres, la petición pasa primero por la cadena de guards de `@FarmScope()` (sesión, especie, granjas del usuario y acceso a la granja) y por `RolesGuard`; si alguno falla, la API responde 401 o 403 y la petición no llega al controlador. Para no repetir, esa cadena aparece como un solo participante.

```mermaid {caption="Secuencia de CU-01: registrar parto y generar la camada"}
sequenceDiagram
    autonumber
    actor E as Encargado
    participant UI as Partos.tsx
    participant G as Guards
    participant C as BirthsController
    participant S as BirthsService
    participant R as BirthsRepository
    participant DB as PostgreSQL
    participant A as AuditLogService
    E->>UI: Elige la hembra, la fecha y las crías vivas, muertas y sus pesos
    UI->>G: POST /cuyes/births (Bearer, x-farm-id, x-species-id)
    G->>C: petición autorizada
    C->>S: register(farmId, userId, body)
    S->>S: valida fecha (no futura), cantidades y pesos
    alt datos inválidos
        S-->>C: fail(mensaje, 400, campo)
        C-->>UI: 400 con el campo
        UI-->>E: marca el campo con el error
    else datos válidos
        S->>R: findActiveFemale(farmId, idHembra)
        R->>DB: SELECT animal activo, hembra, de la granja
        DB-->>R: madre
        S->>R: createBirth(farmId, userId, datos)
        R->>DB: BEGIN
        R->>DB: INSERT partos y parto_pesos
        opt el parto viene de un empadre
            R->>DB: UPDATE empadre_hembras (resultado = preñez)
        end
        R->>DB: UPDATE categoría de la madre a reproductora
        opt hay nacidos muertos
            R->>DB: INSERT mortalidades (tipo neonatal)
        end
        loop por cada cría viva
            R->>DB: siguienteCodigo() en secuencias_codigo
            R->>DB: INSERT animales (gazapo, jaula de la madre)
        end
        R->>DB: COMMIT
        R-->>S: parto y crías
        S->>A: write(crear, parto, después)
        S-->>C: ok(parto con crías, 201)
        C-->>UI: 201 Created
        UI-->>E: «Parto registrado» y lista actualizada
    end
```

```mermaid {caption="Secuencia de CU-02: registrar empadre"}
sequenceDiagram
    autonumber
    actor E as Encargado
    participant UI as Empadres.tsx
    participant G as Guards
    participant C as BreedingsController
    participant S as BreedingsService
    participant R as BreedingsRepository
    participant DB as PostgreSQL
    participant A as AuditLogService
    E->>UI: Elige jaula, macho, hembras, fecha y pesos del macho
    UI->>G: POST /cuyes/breedings
    G->>C: petición autorizada
    C->>S: createBreeding(farmId, userId, body)
    S->>R: getConfigDays(farmId, edad_empadre)
    R-->>S: edad mínima (90 días por defecto)
    S->>R: findAnimal(farmId, idMacho, M)
    loop por cada hembra
        S->>R: findAnimal(farmId, idHembra, H)
        S->>R: getBirthsByFemale(idHembra)
        S->>R: getLastBirthDate(idHembra)
        S->>S: edad mínima, menos de 6 partos y fecha posterior al último parto
    end
    alt alguna regla no se cumple
        S-->>C: fail(mensaje, 400, campo)
        C-->>UI: 400
        UI-->>E: indica qué animal no cumple y por qué
    else algún animal no tiene fecha de nacimiento y no se confirmó
        S-->>C: fail(409, requiere_confirmacion = sin_edad)
        C-->>UI: 409
        UI->>E: ¿Confirma que tienen la edad mínima?
        E->>UI: Confirma
        UI->>G: POST /cuyes/breedings (confirmar_sin_edad = true)
        Note over UI,S: se repite la validación y continúa por la rama siguiente
    else todo válido
        S->>R: createBreeding(datos)
        R->>DB: BEGIN, INSERT pesajes del macho, empadres y empadre_hembras, COMMIT
        R-->>S: empadre
        S->>A: write(crear, empadre, detalle con confirmaciones)
        S-->>C: ok(empadre, 201)
        C-->>UI: 201 Created
        UI-->>E: resumen del empadre (número, fecha, macho y hembras)
    end
```

```mermaid {caption="Secuencia de CU-03: registrar venta"}
sequenceDiagram
    autonumber
    actor E as Encargado
    participant UI as Ventas.tsx
    participant G as Guards
    participant C as SalesController
    participant S as SalesService
    participant R as SalesRepository
    participant DB as PostgreSQL
    participant A as AuditLogService
    E->>UI: Elige los animales, la fecha y el comprobante de caja
    UI->>G: POST /cuyes/sales
    G->>C: petición autorizada
    C->>S: create(farmId, userId, body)
    S->>S: valida fecha, selección de animales y comprobante (tipo, serie, número)
    S->>R: create(farmId, userId, datos)
    R->>DB: BEGIN
    R->>DB: ¿comprobante ya usado?
    alt comprobante repetido
        R->>DB: ROLLBACK
        R-->>S: COMPROBANTE_DUPLICADO y venta previa
        S-->>C: fail(409, venta_previa)
        C-->>UI: 409
        UI-->>E: indica la venta que ya usó ese comprobante
    else comprobante libre
        R->>DB: lockAnimals(ids, activo) con SELECT ... FOR UPDATE
        alt algún animal ya no está activo
            R->>DB: ROLLBACK
            R-->>S: ANIMAL_NO_DISPONIBLE
            S-->>C: fail(409, no_disponibles)
            C-->>UI: 409
            UI-->>E: lista los animales que ya salieron
        else todos activos
            R->>DB: INSERT ventas
            R->>DB: dischargeAnimals(): INSERT venta_animales y estado = baja_venta
            R->>DB: COMMIT
            R-->>S: venta
            S->>A: write(crear, venta, después)
            S-->>C: ok(venta, 201)
            C-->>UI: 201 Created
            UI-->>E: confirma la venta (los animales dejan de estar activos)
        end
    end
```

Tres decisiones se repiten en las secuencias:

- **La transacción vive en el repositorio.** El servicio decide qué hacer; el repositorio garantiza que el parto con sus crías, el empadre con sus hembras o la venta con la baja de cada animal se guarden completos o no se guarde nada.
- **Las reglas que dependen de otros usuarios se comprueban dentro de la transacción.** Dos encargados podrían vender el mismo animal a la vez; por eso la venta bloquea las filas (`FOR UPDATE`) y vuelve a comprobar que siguen activas antes de darlas de baja.
- **La auditoría se escribe después del `COMMIT`.** Así nunca queda constancia de algo que no se guardó. El costo es que, si la escritura en `audit_log` fallara, la operación quedaría hecha sin su registro; se acepta porque la tabla está en la misma base y ese fallo implicaría una caída de la base, visible en los registros del servidor.

## Asignación de responsabilidades (GRASP)

| Patrón GRASP | Dónde se aplica | Justificación |
|------------------|--------------------------------------|--------------------------------------------------------|
| **Controlador** | Un controlador por agregado (`BirthsController`, `BreedingsController`, `SalesController`…) que recibe los eventos del sistema y los pasa a un servicio. | Los eventos del sistema (registrar parto, vender) no los atiende la interfaz ni un controlador único: cada controlador agrupa los de un caso de uso y no contiene reglas, así que la misma lógica podría exponerse por otro medio sin tocar los servicios. |
| **Experto en información** | `NormalizedCode` sabe si un código es válido; `PastDate`, si una fecha puede registrarse; `BreedingsService` conoce las reglas del empadre; `animal-discharge.ts` sabe cómo sacar animales de la población y cómo devolverlos si se anula. | La responsabilidad se da a quien tiene los datos para cumplirla. Dar de baja un animal requiere conocer su estado, su jaula y la tabla de detalle de cada tipo de salida: por eso la venta y la mortalidad usan la misma función en lugar de repetir la lógica. |
| **Creador** | `BirthsRepository` crea las crías porque registra el parto que las contiene; `NewAnimal.register()` crea el animal a partir de los datos del formulario. | Quien agrega o registra a los objetos creados es quien los crea. Las crías se crean en la misma transacción que el parto, con el código siguiente de `secuencias_codigo`, la raza y la jaula de la madre. |
| **Bajo acoplamiento** | Los servicios dependen de puertos abstractos y no de Prisma ni de SQL; los controladores reciben el servicio por token (`@Inject(BIRTHS_SERVICE)`). | Cambiar la persistencia no toca los casos de uso: la migración de consultas SQL a Prisma solo cambió repositorios. |
| **Alta cohesión** | Un servicio por agregado, con métodos que solo tratan ese agregado; los guards verifican una sola condición cada uno. | Cada clase se puede explicar en una frase y cambia por un solo motivo. |
| **Polimorfismo** | `AreaRulesPort`: las reglas de área de cuyes y la implementación neutra responden al mismo contrato. | `MovementsService` advierte si un animal queda fuera de su área sin preguntar la especie con `if`; otra especie aporta sus reglas sin cambiar el servicio. |
| **Fabricación pura** | `AuditLogService`, `SqlBridge`, `CuyesDepsService` y `ServiceResult`. | No representan conceptos del negocio; se crearon para no cargar a las clases del dominio con auditoría, acceso a datos o formato de respuesta. |
| **Indirección** | Los puertos entre servicio y repositorio; `*.providers.ts`, que une cada puerto con su implementación. | La unión entre una abstracción y su implementación está en un solo archivo por módulo, y los servicios no saben qué clase concreta reciben. |
| **Variaciones protegidas** | Los puntos que pueden cambiar se esconden tras una interfaz estable: la base de datos (puertos), la especie (`AreaRulesPort`) y el formato de respuesta HTTP (`ServiceResult` + `unwrapServiceResult`). | Un cambio en esos puntos queda contenido en una clase. |

Puntos en que la asignación todavía es débil, y su mejora prevista (ver también "Compromisos aceptados" en 3.1):

- Varias reglas del empadre y la venta viven en los servicios y no en entidades. Moverlas a `Empadre` y `Venta` haría a esas entidades las expertas de su propia validez.
- Los puertos declaran sus métodos con argumentos `any`, de modo que el compilador no verifica el contrato entre servicio y repositorio.
- Los servicios devuelven códigos HTTP dentro de `ServiceResult`, una responsabilidad de presentación.

## Aplicación de principios SOLID

| Principio | Aplicación en Cuy-System |
|------------|--------------------------------------------------------|
| **S** — Responsabilidad única | Controladores solo traducen HTTP; servicios solo coordinan su caso de uso; repositorios solo acceden a datos; cada guard verifica una sola condición; `AuditLogService` solo registra auditoría. |
| **O** — Abierto/cerrado | Una especie nueva es un módulo que importa `PlatformModule` sin modificarlo; las reglas de área se extienden implementando `AreaRulesPort` (implementación neutra en `platform`, propia en `cuyes`). |
| **L** — Sustitución de Liskov | Cada repositorio extiende la clase abstracta de su puerto; una implementación con Prisma, con SQL o falsa para pruebas es intercambiable sin que el servicio lo note. |
| **I** — Segregación de interfaces | Un puerto por agregado (`AreasRepositoryPort`, `AnimalsRepositoryPort`, …) en lugar de un repositorio general; decoradores granulares (`@CurrentUser()`, `@FarmId()`, `@Roles()`); `platform` solo exporta `RECINTOS_SERVICE`. |
| **D** — Inversión de dependencias | Los servicios dependen de puertos; la unión con la implementación se hace en `*.providers.ts` y los controladores reciben servicios por token (`@Inject(AREAS_SERVICE)`). |

## Patrones de diseño aplicados

Los patrones se aplicaron cuando resolvían un problema concreto del sistema, no por completar un catálogo. Para cada uno se indica dónde está en el código y qué problema resuelve.

### Patrones creacionales

| Patrón | Dónde | Problema que resuelve |
|------------------|--------------------------------------|--------------------------------------------------------|
| **Método de fábrica** (constructor privado y método estático de creación) | `NewAnimal.register()`, `NormalizedCode.create()`, `PastDate.createOptional()` | Impide crear objetos del dominio inválidos: el constructor es privado y el método de fábrica valida antes de construir. Un `NewAnimal` siempre tiene sexo, jaula y fechas válidas, y el servicio ya no repite esos `if`. |
| **Singleton** (gestionado por el contenedor) | Servicios, repositorios y guards de NestJS (alcance por defecto); la instancia `api` de axios en el frontend. | Una sola instancia compartida y sin estado por petición, sin implementar el Singleton a mano: el contenedor de inyección controla el ciclo de vida, lo que evita el estado global y permite reemplazar la instancia en las pruebas. |
| **Inyección de dependencias** | `*.providers.ts` une cada puerto con su repositorio y cada token con su servicio (`{ provide: BirthsRepositoryPort, useExisting: BirthsRepository }`). | Los servicios reciben lo que necesitan en lugar de crearlo. Es la base de la inversión de dependencias (sección 3.7). |

### Patrones estructurales

| Patrón | Dónde | Problema que resuelve |
|------------------|--------------------------------------|--------------------------------------------------------|
| **Adaptador** | `createSqlBridge()` adapta `PrismaClient` a la interfaz de un cliente `pg` (`query`, `connect`, `release`) y traduce sus errores al código de PostgreSQL. Cada `*Repository` adapta su puerto a la base. | Los repositorios escritos con SQL siguieron funcionando cuando el acceso a datos pasó a Prisma, sin reescribir sus consultas. |
| **Fachada** | `SharedDepsService.toDeps()` y `CuyesDepsService.toDeps()` reúnen base de datos, SQL, auditoría y reglas de área; el decorador `@FarmScope()` reúne en una línea los cuatro guards de una ruta de granja y su documentación OpenAPI. | Un servicio no necesita conocer ni inyectar cinco dependencias, y un controlador no puede olvidar uno de los guards. |
| **Proxy (de caché)** | `api.get` en `frontend/src/lib/api.ts` envuelve la llamada real: sirve desde caché las lecturas de los últimos 30 s, reutiliza la petición en curso si dos pantallas piden lo mismo y vacía la caché tras cualquier escritura. | Al navegar entre pantallas no se repiten las mismas consultas, y las pantallas siguen llamando a `api.get` sin saber que hay caché. |
| **Objeto de valor** | `NormalizedCode` y `PastDate`: inmutables y comparables por su valor. | El código "um 001" y "UM001" son el mismo animal; la regla de normalización está en un solo lugar. |

### Patrones de comportamiento

| Patrón | Dónde | Problema que resuelve |
|------------------|--------------------------------------|--------------------------------------------------------|
| **Estrategia** | `AreaRulesPort` con dos implementaciones: `cuyesAreaRules` (qué categoría y sexo van en cada tipo de área) y la neutra de `platform`. `MovementsService` usa la que le entrega `CuyesDepsService`. | Las reglas de alojamiento cambian según la especie; el servicio de traslados no cambia. |
| **Objeto nulo** | `createNoOpAreaRules()`: acepta cualquier animal en cualquier área. | Una especie sin reglas propias no obliga a preguntar `if (reglas)` en cada traslado. |
| **Cadena de responsabilidad** | Guards de NestJS en orden: `JwtAuthGuard` → `SpeciesGuard` → `LoadUserFarmsGuard` → `FarmAccessGuard` → `RolesGuard`. | Cada eslabón comprueba una condición y corta la petición con 401 o 403; el controlador recibe solo peticiones autorizadas y cada comprobación se puede cambiar sin tocar las otras. |
| **Resultado** (en lugar de excepciones) | `ServiceResult` con `ok()` y `fail()`; `unwrapServiceResult()` lo convierte en respuesta HTTP. | Los errores esperados del negocio (fecha futura, comprobante repetido) llegan al cliente con el campo afectado y datos extra, como la venta que ya usó el comprobante o la confirmación que falta. |
| **Promesa de confirmación** | `confirmar()` y `pedirMotivo()` en `Confirmaciones.tsx` devuelven una promesa que resuelve el diálogo montado una sola vez en la aplicación. | Reemplaza `window.confirm` y `window.prompt` con el estilo del sistema, sin cambiar el flujo del código que pregunta: `if (!(await confirmar(...))) return;`. |

### Patrones de arquitectura empresarial

| Patrón | Dónde | Problema que resuelve |
|------------------|--------------------------------------|--------------------------------------------------------|
| **Repositorio** | Un puerto y un repositorio por agregado. | Los casos de uso piden y guardan objetos del negocio sin escribir SQL. |
| **Unidad de trabajo** | `BEGIN`/`COMMIT`/`ROLLBACK` en el repositorio, sobre el cliente transaccional de `SqlBridge.connect()`. | Un parto con sus crías, un empadre con sus hembras y una venta con sus bajas se guardan completos o no se guardan. |
| **Registro** | `AreaRulesRegistry`: cada módulo de especie registra sus reglas al iniciar (`CuyesModule.onModuleInit`). | Deja preparado el punto de extensión para una segunda especie. Hoy hay una sola, y los servicios toman las reglas de `CuyesDepsService`. |

### Patrones considerados y descartados

| Patrón | Motivo |
|------------------|--------------------------------------------------------|
| Observador o bus de eventos para la auditoría | Cada caso de uso llama a `AuditLogService.write()` de forma explícita. Un bus desacoplaría más, pero ocultaría qué operaciones se auditan y con qué detalle, algo que el sistema necesita mostrar con claridad. |
| CQRS (modelos separados de lectura y escritura) | El volumen de una granja universitaria (sección 4.5) no lo justifica. Las lecturas pesadas, como inventario y reportes, ya tienen consultas propias en su repositorio. |
| Mediador entre módulos | `cuyes` y `platform` se comunican por tokens de servicio exportados (`RECINTOS_SERVICE`); con dos módulos, un mediador solo añadiría una capa. |
