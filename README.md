# Cuy-System — Sistema de gestión y trazabilidad del ciclo productivo de cuyes

Sistema web para la **Facultad de Zootecnia (UNAS)**. Reemplaza el registro en papel y automatiza inventarios, trazabilidad y exportación Excel de las unidades de crianza.

Diseñado como plataforma **multigranja y modular por especie**: un núcleo compartido (acceso, granjas, usuarios) y módulos operativos por animal (hoy **cuyes**; mañana conejos, cerdos, etc.).

## Conceptos clave

| Concepto | Descripción |
|----------|-------------|
| **Especie** | Módulo funcional (cuyes, conejos…). Define catálogos, ciclo reproductivo y reglas propias. |
| **Granja** | Unidad de crianza; pertenece a **una sola especie**. |
| **Jerarquía** | especie → granja → área → jaula → animal |
| **Contexto de sesión** | Tras el inicio de sesión se elige la granja (si el usuario tiene más de una); la especie es la de la granja. El superadmin entra directo a Usuarios y Granjas. |
| **Multitenancy** | Cada request lleva `x-species-id` y `x-farm-id`; el backend valida alcance por rol y granja. |

## Arquitectura

### Backend (`backend/src/`)

```
main.ts, app.module.ts   Entrada NestJS
shared/                  Cross-cutting (Prisma, guards, audit, SQL bridge)
platform/                Módulo plataforma (Clean Architecture)
cuyes/                   Módulo cuyes (Clean Architecture)
database/ + scripts/db/  Migración SQL y seed (CLI TypeScript, fuera del runtime Nest)
```

Cada módulo (`platform`, `cuyes`) sigue **Clean Architecture**:

| Capa | Carpeta | Responsabilidad |
|------|---------|-----------------|
| **Domain** | `domain/` | Reglas de negocio, `domain/ports/*RepositoryPort` (contratos) |
| **Application** | `application/` | Casos de uso (`*.service.ts`), orquestación, `ServiceResult` |
| **Infrastructure** | `infrastructure/persistence/` | Adaptadores Prisma/SQL (implementan los ports) |
| **Presentation** | `presentation/http/` | Controllers HTTP Nest |

Los casos de uso dependen de **ports**, no de implementaciones concretas. Nest enlaza `{ provide: XRepositoryPort, useExisting: XRepository }`.

Los repositorios usan **Prisma** y, donde hace falta, SQL raw vía puente en `shared/database/sql-bridge.ts`.

### Frontend (`frontend/`)

Next.js 15 App Router + **TypeScript** (`src/app/`). Pantallas en `src/views/`; layout y auth en `src/components/` y `src/context/`. Utilidades en `src/lib/` (`api`, `ui`, `navigation`). Alias `@/*` → `src/*`. Variable `NEXT_PUBLIC_API_URL`.

### API (resumen)

| Prefijo | Contenido |
|---------|-----------|
| `/api/v1/auth`, `/users`, `/farms`, `/species`, `/areas`, `/recintos`, `/animals`, `/weighings`, `/treatments`, `/mortality`, `/audit` | Plataforma (común a todas las especies) |
| `/api/v1/cuyes/breedings`, `/births`, `/weanings`, `/movements`, `/sales`, `/inventory`, `/alerts`, `/ranking`, `/reports`, `/catalogs` | Módulo cuyes |

Headers requeridos en operaciones de granja: `Authorization`, `x-species-id`, `x-farm-id`.

Documentación interactiva (Swagger), solo en desarrollo (`npm run dev`): [http://localhost:3001/api-docs](http://localhost:3001/api-docs) — especificación OpenAPI en `/api-docs-json`. Con `npm start` (`NODE_ENV=production`) no se publica.

## Stack

| Capa | Tecnología |
|------|------------|
| Frontend | Next.js 15 (React 18, TypeScript), axios |
| Backend | NestJS 12 (TypeScript) |
| ORM | Prisma 6 + PostgreSQL |
| Auth | JWT, bcrypt |
| Despliegue | Docker Compose (PostgreSQL 17, API, web y respaldo diario) |

## Instalación con Docker (recomendada)

Solo se necesita [Docker](https://docs.docker.com/get-docker/) con Docker Compose. No hace falta instalar Node ni PostgreSQL.

1. Copie `.env.example` como `.env` en la raíz del repositorio y complete `DB_PASSWORD` y `JWT_SECRET` (por ejemplo, con `openssl rand -hex 32`).
2. Levante todo:

   ```bash
   docker compose up -d
   ```

3. Abra [http://localhost:3000](http://localhost:3000) e ingrese con las [credenciales iniciales](#credenciales-de-prueba).

La primera vez se construyen las imágenes (unos minutos). Después `docker compose up -d` tarda segundos, porque reutiliza las imágenes y la base.

| Servicio | Qué hace | Puerto |
|---|---|---|
| `db` | PostgreSQL 17. Los datos viven en el volumen `cuy-system_datos` | interno |
| `backend` | API. Al arrancar aplica la migración y, **solo si la base está vacía**, carga los datos iniciales | 3001 |
| `frontend` | Web | 3000 |
| `backup` | Copia diaria verificada en la carpeta `./backups` del equipo (7 diarias, 4 semanales, 12 mensuales) | — |

**Los datos se conservan** al detener los contenedores (`docker compose down`), al reiniciarlos y al reiniciar el equipo. Los servicios se reinician solos si fallan. Solo `docker compose down -v` borra la base: no lo use sin un respaldo.

### Operación

| Tarea | Comando |
|---|---|
| Ver el estado | `docker compose ps` |
| Ver los logs | `docker compose logs -f backend` |
| Detener | `docker compose down` |
| Actualizar tras `git pull` | `docker compose up -d --build` (reconstruye solo lo que cambió; los datos se conservan) |
| Respaldo manual | `docker compose exec backup node dist-scripts/scripts/db/backup.js` |

**Restaurar un respaldo.** Reemplaza todos los datos actuales por los del archivo:

```bash
docker compose stop backup frontend backend
docker compose run --rm --no-deps backup node dist-scripts/scripts/db/backup.js restore /backups/<archivo>.dump --yes
docker compose up -d
```

**Entrar desde otras computadoras de la red.** En `.env`, cambie `localhost` por la IP del servidor en `NEXT_PUBLIC_API_URL` y `CORS_ORIGIN`, y ejecute `docker compose up -d --build`. La dirección de la API queda fija en la web al construirla.

## Desarrollo sin Docker

### Requisitos

- Node.js 24
- PostgreSQL
- Copiar variables de entorno: `backend/.env.example` → `backend/.env` (obligatorio `JWT_SECRET`)

### Base de datos

```bash
cd backend
npm install
npm run db:migrate    # crea tablas (schema.sql)
npm run db:seed       # datos iniciales
npm run db:generate   # cliente Prisma
```

### Desarrollo

```bash
# Terminal 1 — API (puerto 3001)
cd backend && npm run dev

# Terminal 2 — UI (puerto 3000)
cd frontend && npm install && npm run dev
# Opcional: frontend/.env con NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
```

### Producción

```bash
cd backend && npm run build && npm start
cd frontend && npm run build && npm start
```

### Credenciales de prueba

| Rol | Email | Contraseña |
|-----|-------|------------|
| Superadmin | superadmin@unas.edu.pe | Admin123! |
| Admin | admin@unas.edu.pe | Admin123! |
| Encargado | encargado@unas.edu.pe | Admin123! |

## Estructura del repositorio

```
Cuy-system/
├── backend/
│   ├── prisma/schema.prisma      Esquema ORM
│   ├── database/schema.sql       Esquema SQL idempotente (db:migrate)
│   ├── scripts/db/               migrate.ts, seed.ts, backup.ts
│   ├── src/
│   │   └── platform/ cuyes/ shared/   Módulos Nest (Clean Architecture)
│   └── test/                     Pruebas unitarias y de integración
├── frontend/
│   ├── src/app/                  Rutas App Router
│   ├── src/views/                Pantallas (importadas desde page.tsx)
│   ├── src/components/           Componentes reutilizables (Campo, BarraFiltros, Dialogo…)
│   ├── src/lib/                  Cliente de la API, tema, rutas, formatos
│   ├── test/                     Pruebas del frontend
│   └── public/                   Recursos estáticos
├── docs/                         Requisitos, backlog, guías
│   └── entregable_final/         Documento de Diseño Detallado (Markdown y Word)
└── docker-compose.yml            Base de datos, API, web y respaldo
```

## Scripts útiles (backend)

| Comando | Descripción |
|---------|-------------|
| `npm run build` | Compilar Nest (`dist/`) |
| `npm run dev` | API Nest en watch |
| `npm run db:migrate` | Migración SQL inicial |
| `npm run db:seed` | Seed de datos |
| `npm run db:generate` | Generar cliente Prisma |
| `npm run db:studio` | Explorar DB con Prisma Studio |
| `npm run db:check-salidas` | Listar ventas y mortalidades que no dieron de baja a sus animales (solo lectura) |
| `npm test` | Pruebas unitarias; con `TEST_DATABASE_URL` (una base vacía cuyo nombre contenga `test`) ejecuta también las de integración, que borran esa base |

## Pruebas

```bash
cd backend
npm test                                                   # solo unitarias
TEST_DATABASE_URL=postgresql://usuario:clave@localhost:5432/cuy_test npm test   # también integración

cd frontend
npm test                                                   # pruebas del frontend
```

- **Unitarias** (`test/*.unit.test.ts`): reglas de venta, mortalidad, parto, destete, empadre y resumen mensual con repositorios falsos (RNF-21). No necesitan base de datos.
- **Integración** (`test/*.integration.test.ts`): se ejecutan contra PostgreSQL y comprueban, entre otras cosas, que una operación fallida no deja nada guardado (RNF-15). Borran la base indicada, por eso su nombre debe contener `test`.
- **Frontend** (`frontend/test/*.test.mjs`): etiquetas en todos los campos, diálogos, filtros, rutas, contraste de colores (WCAG 2.1 AA) y formatos de fecha, número y moneda en es-PE. No necesitan la API.
- GitHub Actions las ejecuta en cada pull request ([pruebas.yml](.github/workflows/pruebas.yml)), junto con la verificación de tipos del backend y del frontend, y construye y levanta el sistema completo con Docker Compose.
- Cada error que se corrige agrega la prueba que lo reproduce.

## Documentación

**Documento de Diseño Detallado** (trabajo final del curso Diseño Detallado de Software): [docs/entregable_final](docs/entregable_final/README.md). Se genera en Word con `node tools/build.mjs`. El prototipo interactivo de la interfaz está en [Figma](https://www.figma.com/design/cMLTMaUL7Gae391lrUI8w2).

Los requisitos (65 historias de usuario, backlog por entregas, actores, RF y RNF) están en `docs/`:

- [Visión y alcance](docs/vision.md)
- [Actores y permisos](docs/actores.md)
- [Historias de usuario](docs/historias-de-usuario.md)
- [Backlog por entregas](docs/backlog.md)
- [Requisitos funcionales](docs/requisitos-funcionales.md)
- [Requisitos no funcionales](docs/requisitos-no-funcionales.md)
- [Agregar nuevas especies](docs/modulos-futuros.md)

## Roadmap (alto nivel)

1. **Entrega 1** — Registro digital + Excel oficial (cuyes)
2. **Entrega 2** — Operación diaria (movimientos, pesajes, sanidad, inventario)
3. **Entrega 3** — Alertas avanzadas y ranking reproductivo
4. **Futuro** — Módulos conejos, cerdos y demás especies sobre la misma plataforma
