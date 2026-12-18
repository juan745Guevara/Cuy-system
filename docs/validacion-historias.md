# Validación de historias de usuario contra la implementación

**Facultad de Zootecnia — UNAS** · Revisión del código actual: backend NestJS (`backend/src/`) y frontend Next.js (`frontend/src/`).

Fecha: 14/12/2026, actualizada el 16/12/2026 tras cerrar los issues #24 a #48; conteos de pruebas verificados el 18/12/2026 (issue #70) · Documento fuente: [historias-de-usuario.md](historias-de-usuario.md) · Reemplaza la revisión del 15/09/2026, que se hizo sobre la versión anterior en Express.

## Cómo se revisó

- Cada criterio de aceptación se buscó en el controlador, el servicio y la pantalla que lo implementan.
- Lo que se corrigió en los issues #5 a #10 y #13 se comprobó con pruebas automáticas (`npm test`, 161 pruebas del backend contra PostgreSQL y 36 del frontend) y en el navegador.
- Una historia es **parcial (`⚠️`)** si incumple al menos un criterio. En ese caso la nota dice qué criterio falta y en qué issue se resuelve.
- Las brechas se agruparon al final en los issues #24 a #32, creados con esta revisión. Todos están cerrados.
- La suite automática tiene hoy 161 pruebas en el backend (47 unitarias y 114 contra PostgreSQL) y 36 en el frontend, y corre en cada pull request. El detalle por suite está en «Pruebas automáticas por suite».

## Resultado general

**64 de 65 historias cumplen sus criterios (`✅`)** · **1 es parcial (`⚠️`)** · **0 sin implementar (`❌`)**.

| Parte | Total | ✅ | ⚠️ | ❌ |
|---|---|---|---|---|
| Núcleo (NUC-01 a NUC-41) | 41 | 41 | 0 | 0 |
| Módulo cuyes (CUY-01 a CUY-24) | 24 | 23 | 1 | 0 |
| **Total** | **65** | **64** | **1** | **0** |

La única parcial es CUY-17: el plazo del destete espera la confirmación de la unidad ([#11](https://github.com/juan745Guevara/Cuy-system/issues/11)).

En la revisión del 14/12 el total coincidía con la anterior, pero no eran las mismas historias. Ahora cumplen las alertas (NUC-33, CUY-18), la continuidad del resumen mensual (NUC-29 en el cálculo), la auditoría (NUC-41), los borradores (NUC-38), el ranking (CUY-19), los descartes agrupados (CUY-21) y los rangos de peso (CUY-16 en lo persistente). Esta revisión, en cambio, encontró fallas nuevas en las exportaciones, en los códigos duplicados y en algunas fechas.

---

## Parte 1 — Núcleo (41)

### Épica N1 — Acceso y contexto de trabajo (NUC-01 a NUC-08)

| Hist | Estado | Sustento en el código | Notas |
|---|---|---|---|
| NUC-01 | ✅ | `auth.controller.ts` (login, logout, me); `AuthContext.tsx` cierra la sesión tras 30 min sin actividad | Mensaje genérico ante credenciales incorrectas. |
| NUC-02 | ✅ | `/seleccionar-granja` (especie → granja); `FarmScope` y `FarmAccessGuard` en el backend | Con una sola granja se elige sola. |
| NUC-03 | ✅ | `Dashboard.tsx` con `inventory/monthly-summary`, ocupación y alertas | Usa los mismos endpoints que el inventario. |
| NUC-04 | ✅ | `farms.controller.ts` (crear, editar, desactivar) | La especie no se puede cambiar. |
| NUC-05 | ✅ | `PUT /farms/:id/users` | Quitar acceso no borra registros. |
| NUC-06 | ✅ | `users.controller.ts` | Solo el superadmin crea o desactiva admins. |
| NUC-07 | ✅ | `users.service.ts` | El admin no crea admins ni superadmins. |
| NUC-08 | ✅ | `users.repository.ts` registra `escalada_bloqueada` | Rechazo con mensaje claro. |

### Épica N2 — Ficha de animal (NUC-09 a NUC-12)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| NUC-09 | ✅ | `POST /animals` | Sexo y jaula obligatorios; raza de catálogo. Desde [#37](https://github.com/juan745Guevara/Cuy-system/issues/37) el código se asigna solo (UM machos, UH hembras, también las crías) y el formulario muestra el que tocará. |
| NUC-10 | ✅ | `PATCH /animals/:id` (`PastDate` para la fecha de baja) | Las particularidades se agregan sin sobrescribir. |
| NUC-11 | ✅ | `GET /animals/search/:codigo` | Normaliza el código; línea de tiempo con todos los eventos. |
| NUC-12 | ✅ | `GET /animals` con filtros combinados y orden; `Animales.tsx` | La exportación de la lista es NUC-37. |

### Épica N3 — Áreas, jaulas y movimientos (NUC-13 a NUC-20)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| NUC-13 | ✅ | `recintos.controller.ts` | Nombre normalizado y único por granja; desactivación sin borrar. |
| NUC-14 | ✅ | `POST /cuyes/movements/relocate` | Varios animales o jaula completa; fecha entre el nacimiento y hoy. |
| NUC-15 | ✅ | `GET /cuyes/movements/animal/:id` y `/cage/:id`; historial de la ficha | Desde #9 el destete deja su traslado con motivo «Destete». |
| NUC-16 | ✅ | `areas.controller.ts` | Desactivar exige reubicar las jaulas. |
| NUC-17 | ✅ | `GET /areas/summary`; `Areas.tsx` | Distingue jaulas vacías y ocupadas. |
| NUC-18 | ✅ | `cage-checks.ts` (409 que se confirma), `GET /cuyes/movements/overcapacity` | La misma regla vale para Movimientos y destete (#9). |
| NUC-19 | ✅ | `area-purpose.ts`, `GET /cuyes/movements/out-of-area` | Confirmar en Movimientos pide motivo. |
| NUC-20 | ✅ | `POST /cuyes/movements/transfer` (roles superadmin, admin, supervisor) | Misma especie, choque de código y alcance en ambas granjas. |

### Épica N4 — Pesaje (NUC-21 a NUC-23)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| NUC-21 | ✅ | `POST /weighings` | Rechaza fuera de 20–3000 g; pide confirmar fuera del rango de la categoría. Una fecha imposible responde 400 (NUC-39). |
| NUC-22 | ✅ | `POST /weighings/batch` | Omite los que no tienen peso e informa cuántos registró. |
| NUC-23 | ✅ | `GET /weighings/animal/:id` (ganancia), `/average`; gráfico de barras en `Pesajes.tsx` | |

### Épica N5 — Sanidad (NUC-24 a NUC-25)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| NUC-24 | ✅ | `POST /treatments` | Calcula la fecha de término; animal, jaula, área o grupo. |
| NUC-25 | ✅ | `GET /treatments/in-progress?id_area`, `PATCH /treatments/:id/complete` | |

### Épica N6 — Mortalidad y ventas (NUC-26 a NUC-27)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| NUC-26 | ✅ | `POST /mortality`; `SelectorAnimales.tsx` | Desde #5, al escribir una cantidad el sistema propone los animales y da de baja a esos. Así la población nunca queda descuadrada. Los nacidos muertos pasan solos desde el parto (#8). |
| NUC-27 | ✅ | `POST /cuyes/sales` | Igual que NUC-26: la cantidad se cubre con animales concretos (#5). Exige el comprobante de caja. |

### Épica N7 — Inventario y población (NUC-28 a NUC-32)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| NUC-28 | ✅ | `GET /cuyes/inventory/population?fecha=` | El animal cuenta desde su fecha de nacimiento (sin ella, desde su carga), sale con su muerte, venta o descarte y pertenece a la granja que tenía ese día según sus transferencias (probado en `poblacion.integration.test.ts`, [#27](https://github.com/juan745Guevara/Cuy-system/issues/27)). La pantalla de Inventario todavía muestra solo la población de hoy. |
| NUC-29 | ✅ | `GET /cuyes/inventory/monthly-summary`, `GET /cuyes/reports/monthly-inventory` | La continuidad se calcula de verdad (población inicial + nacimientos − mortalidad − ventas ± transferencias = final). Los nacidos muertos cuentan en ambos lados (#8). El cuadro se exporta desde Inventario ([#24](https://github.com/juan745Guevara/Cuy-system/issues/24)). |
| NUC-30 | ✅ | `GET /cuyes/inventory/consolidated` | Agrupa por especie; solo las granjas del usuario. |
| NUC-31 | ✅ | `GET /cuyes/inventory/by-area`, `/by-category-area` | |
| NUC-32 | ✅ | `inventory.service.ts` `getConsolidated` (`?id_especie=`); tabla en `Inventario.tsx` | Muestra una fila por granja y los totales, con filtro por especie (también en el Excel del consolidado). Cada fila tiene «Abrir», que cambia la granja de trabajo; la granja activa se marca como «Granja actual» (probado en `consolidado.integration.test.ts`, [#28](https://github.com/juan745Guevara/Cuy-system/issues/28)). |

### Épica N8 — Alertas (NUC-33 a NUC-35)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| NUC-33 | ✅ | `alerts.service.ts` (cuatro tipos) | Cada alerta tiene un botón con lo que hay que hacer («Registrar parto», «Registrar resultado»…) que abre una página que existe; «sin preñez» abre la ficha de la hembra. Una prueba lo comprueba. |
| NUC-34 | ✅ | `POST /cuyes/alerts/discard`; cierre automático al registrar el evento | Las descartadas quedan en su columna con la fecha y el motivo, también después de recargar. La pantalla muestra Vencidas, Próximas y Descartadas. |
| NUC-35 | ✅ | `GET/PUT /cuyes/alerts/config` | Por granja; se puede desactivar cada tipo. |

### Épica N9 — Reportes y exportación (NUC-36 a NUC-37)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| NUC-36 | ✅ | `reports.controller.ts` (`females`, `males`, `monthly-inventory`, `animals`, `consolidated`); botones de `Inventario.tsx` | Encabezado oficial; una granja o el consolidado de todas; sin datos avisa en vez de descargar. Desde [#24](https://github.com/juan745Guevara/Cuy-system/issues/24) todos los botones funcionan y una prueba compara las rutas del frontend con las del backend. |
| NUC-37 | ✅ | `GET /cuyes/reports/animals` con los filtros de la lista; mes o año en Inventario | Desde [#24](https://github.com/juan745Guevara/Cuy-system/issues/24) el Excel de Animales respeta todos los filtros de la pantalla. Todos los Excel indican en la fila 3 la granja y la especie; el consolidado indica cuántas granjas incluye y qué especie filtró (probado en `reportes.integration.test.ts`). |

### Épica N10 — Confiabilidad de los datos (NUC-38 a NUC-41)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| NUC-38 | ✅ | `draftForm.ts` en Animales, Partos, Destetes, Empadres, Mortalidad, Movimientos, Pesajes, Sanidad y Ventas | |
| NUC-39 | ✅ | `isValidDateStr` y `esFechaFutura` en venta, mortalidad, parto, destete, empadre, sanidad, traslado, transferencia, pesaje y pesaje por lote (probado en `reglas.unit.test.ts`) | Una fecha imposible como `2025-02-29` o `2026-13-01` responde 400 «Fecha inválida» antes de llegar a la base ([#26](https://github.com/juan745Guevara/Cuy-system/issues/26)). |
| NUC-40 | ✅ | `normalizeCodigo` + `UNIQUE(id_granja, codigo_norm)`; `esClaveDuplicada` en `service-result.kernel.ts` | Un código, nombre o email repetido responde 409 con un mensaje claro en animales, reproductoras, reproductores, razas, categorías, áreas, jaulas, granjas y usuarios; reproductoras y reproductores indican qué animal ya tiene el código ([#25](https://github.com/juan745Guevara/Cuy-system/issues/25)). La asignación automática del código se propone en #37. |
| NUC-41 | ✅ | `audit.write` con `antes`/`despues` en 18 servicios; `GET /audit?entidad&id_entidad`; anulación de ventas y mortalidades (#5) | Lo anulado queda marcado y deja de contar en todos los resúmenes. |

---

## Parte 2 — Módulo Cuyes (24)

### Épica C1 — Configuración del módulo (CUY-01 a CUY-05)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| CUY-01 | ✅ | `catalogs.controller.ts` (razas: alta y desactivación) | Las desactivadas siguen en los históricos. |
| CUY-02 | ✅ | `GET /cuyes/catalogs/transitions` y `POST /cuyes/catalogs/transitions/apply`; pantalla «Cambios de categoría» (Animales y manejo) | El sistema propone gazapo → recría desde `edad_recria` y recría → reproductora o reproductor desde `edad_empadre`; el encargado confirma una por una o en grupo, y queda en la auditoría (probado en `transiciones.unit.test.ts`, [#29](https://github.com/juan745Guevara/Cuy-system/issues/29)). |
| CUY-03 | ✅ | «Jaula» en todas las pantallas; nombres normalizados | |
| CUY-04 | ✅ | `area-purpose.ts` (siete propósitos y «otro») | |
| CUY-05 | ✅ | `animalMatchesArea`; el área de empadre admite al macho | Listado de animales fuera de área en Movimientos. |

### Épica C2 — Reproductoras (CUY-06 a CUY-11)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| CUY-06 | ✅ | `POST /cuyes/breedings/breeding-females` | Al guardar, el sistema asigna el código UH y la categoría reproductora de la especie, sin depender del formulario ([#30](https://github.com/juan745Guevara/Cuy-system/issues/30), probado en `reglas.unit.test.ts`). El código repetido responde 409 desde [#25](https://github.com/juan745Guevara/Cuy-system/issues/25). |
| CUY-07 | ✅ | `POST /cuyes/breedings` | Macho activo; fecha no futura ni anterior al último parto; abre la alerta de parto. El macho y las hembras deben tener la edad mínima; sin fecha de nacimiento se pide confirmar la edad (409 `sin_edad`) y queda en la auditoría ([#61](https://github.com/juan745Guevara/Cuy-system/issues/61)). |
| CUY-08 | ✅ | `POST /cuyes/births` | Desde #8 se puede registrar una camada toda muerta, y sus muertos pasan a mortalidad neonatal en la misma transacción. |
| CUY-09 | ✅ | `POST /cuyes/weanings`, `GET /cuyes/weanings/births/:id/pups` | Desde #6 hay un solo destete por parto. Desde #7 cada cría se marca destetada (con su peso) o muerta. Desde #9 el traslado queda registrado y se revisa la capacidad. El plazo del aviso es #11. |
| CUY-10 | ✅ | `PATCH /cuyes/breedings/:id/females/:fid` | El resultado (vacía, aborto, murió o preñez) se guarda con su fecha en `empadre_hembras.fecha_resultado`: obligatoria, válida, no futura y no anterior al empadre. «Murió» da de baja y registra la mortalidad con esa fecha, y la ficha de la reproductora la muestra (probado en `resultado-ciclo.integration.test.ts`, [#31](https://github.com/juan745Guevara/Cuy-system/issues/31)). |
| CUY-11 | ✅ | `GET /cuyes/breedings/breeding-females/:id`; `Reproductoras.tsx` exporta su registro | |

### Épica C3 — Reproductores (CUY-12 a CUY-15)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| CUY-12 | ✅ | `POST /cuyes/breedings/breeding-males` | Al guardar, el sistema asigna el código UM y la categoría reproductor de la especie, sin depender del formulario ([#30](https://github.com/juan745Guevara/Cuy-system/issues/30), probado en `reglas.unit.test.ts`). El código repetido responde 409 desde [#25](https://github.com/juan745Guevara/Cuy-system/issues/25). |
| CUY-13 | ✅ | `POST /cuyes/breedings` | Preñadas ≤ hembras; se refleja en el macho y en cada hembra. |
| CUY-14 | ✅ | `GET /cuyes/breedings/breeding-males/:id` | % de preñez y camada promedio desde los partos. |
| CUY-15 | ✅ | `GET /cuyes/breedings/cage/:id/females`, `POST /cuyes/breedings/:id/close` | Devuelve el macho en un paso y deja el traslado. |

### Épica C4 — Pesos y alertas del cuy (CUY-16 a CUY-18)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| CUY-16 | ✅ | Tabla `rangos_peso` por granja; confirmación `fuera_rango` | Los rangos se guardan y se confirman. Los pesos de parto, destete y empadre pasan al historial: el peso del macho antes del empadre con la fecha del empadre y el de después con su propia fecha, al registrar o al cerrar el empadre (probado en `pesos-empadre.integration.test.ts`, [#32](https://github.com/juan745Guevara/Cuy-system/issues/32)). |
| CUY-17 | ✅ | `config_alertas` con gestación 67, destete 15, `edad_recria` 21 y `edad_empadre` 90 | El empadre y la propuesta de CUY-02 usan los plazos configurados de la granja ([#29](https://github.com/juan745Guevara/Cuy-system/issues/29)). El destete pasó a 15 días, como el proceso de la unidad ([#11](https://github.com/juan745Guevara/Cuy-system/issues/11)); las granjas con el 14 de fábrica se actualizan y un valor guardado por la granja se respeta (`plazo-destete.integration.test.ts`). |
| CUY-18 | ✅ | `alerts.service.ts` | Los cuatro tipos llevan a su pantalla (#10). Desde #8 un parto sin crías vivas no genera alerta de destete. |

### Épica C5 — Reproductores élite (CUY-19 a CUY-21)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| CUY-19 | ✅ | `ranking.service.ts` | Filtros por raza y categoría; marca «datos insuficientes» con menos de 2 partos. El peso al destete cuenta a todas las crías (#7). |
| CUY-20 | ✅ | `GET/PUT /cuyes/ranking/config` | Se pueden ajustar los siete pesos del puntaje, con su nombre; antes faltaba el peso al destete. |
| CUY-21 | ✅ | `POST /cuyes/ranking/:id/mark`; `GET/POST /cuyes/sales/discards` | Los descartes se agrupan para la venta. |

### Épica C6 — Exportación a Excel de la unidad (CUY-22 a CUY-24)

| Hist | Estado | Sustento | Notas |
|---|---|---|---|
| CUY-22 | ✅ | `GET /cuyes/reports/females` | Una hembra desde su ficha o todas desde Inventario ([#24](https://github.com/juan745Guevara/Cuy-system/issues/24)). |
| CUY-23 | ✅ | `GET /cuyes/reports/males` | Botón «Machos (todos)» en Inventario ([#24](https://github.com/juan745Guevara/Cuy-system/issues/24)). |
| CUY-24 | ✅ | `GET /cuyes/reports/monthly-inventory` | Un mes o el año completo en 12 hojas, según el año elegido ([#24](https://github.com/juan745Guevara/Cuy-system/issues/24)). |

---

## Pruebas automáticas por suite (verificadas el 18/12/2026)

Corridas con `npm test` dentro de Docker: el backend contra PostgreSQL 17 y el frontend con Node 24. Todas las pruebas pasan.

**Backend**

| Suite | Pruebas | Pasan | Fallan |
|---|---|---|---|
| alertas.unit.test.ts | 5 | 5 | 0 |
| auditoria-fechas.integration.test.ts | 2 | 2 | 0 |
| codigos.integration.test.ts | 7 | 7 | 0 |
| consolidado.integration.test.ts | 4 | 4 | 0 |
| conteos.integration.test.ts | 2 | 2 | 0 |
| destetes.integration.test.ts | 15 | 15 | 0 |
| duplicados.integration.test.ts | 3 | 3 | 0 |
| errores.unit.test.ts | 3 | 3 | 0 |
| flujo.integration.test.ts | 3 | 3 | 0 |
| hoy.unit.test.ts | 2 | 2 | 0 |
| ids-de-ruta.integration.test.ts | 4 | 4 | 0 |
| normalizacion-a.integration.test.ts | 2 | 2 | 0 |
| normalizacion-bcd.integration.test.ts | 8 | 8 | 0 |
| partos.integration.test.ts | 8 | 8 | 0 |
| permisos.integration.test.ts | 2 | 2 | 0 |
| permisos.unit.test.ts | 6 | 6 | 0 |
| pesajes.integration.test.ts | 4 | 4 | 0 |
| pesos-empadre.integration.test.ts | 9 | 9 | 0 |
| plazo-destete.integration.test.ts | 2 | 2 | 0 |
| poblacion.integration.test.ts | 5 | 5 | 0 |
| ranking.integration.test.ts | 3 | 3 | 0 |
| reglas.unit.test.ts | 20 | 20 | 0 |
| reportes.integration.test.ts | 6 | 6 | 0 |
| reportes.unit.test.ts | 2 | 2 | 0 |
| resultado-ciclo.integration.test.ts | 3 | 3 | 0 |
| salidas.integration.test.ts | 14 | 14 | 0 |
| salidas.unit.test.ts | 6 | 6 | 0 |
| seguridad.integration.test.ts | 8 | 8 | 0 |
| transiciones.unit.test.ts | 3 | 3 | 0 |
| **Total** | **161** | **161** | **0** |

**Frontend**

| Suite | Pruebas | Pasan | Fallan |
|---|---|---|---|
| dialogos.test.mjs | 2 | 2 | 0 |
| etiquetas.test.mjs | 1 | 1 | 0 |
| filtros.test.mjs | 6 | 6 | 0 |
| flujo.test.mjs | 4 | 4 | 0 |
| hallazgos-gui.test.mjs | 11 | 11 | 0 |
| helpers.test.mjs | 4 | 4 | 0 |
| permisos.test.mjs | 5 | 5 | 0 |
| rutas.test.mjs | 3 | 3 | 0 |
| **Total** | **36** | **36** | **0** |

## Issues creados por esta revisión

Agrupan las brechas anteriores. Todos están cerrados. La duración del destete (CUY-17) sigue en [#11](https://github.com/juan745Guevara/Cuy-system/issues/11), a la espera de la unidad.

| Issue | Brecha | Prioridad | Historias | Qué falta |
|---|---|---|---|---|
| [#24](https://github.com/juan745Guevara/Cuy-system/issues/24) | **Exportaciones de Inventario** | Alta | NUC-29, NUC-36, NUC-37, CUY-22, CUY-23, CUY-24 | Corregir las rutas de los cuatro botones (`/cuyes/reports/...`, `monthly-inventory`) y enviar el año y el mes. Agregar el botón del consolidado y la opción de año completo. Aplicar al reporte de animales los filtros de sexo, jaula y búsqueda. |
| [#25](https://github.com/juan745Guevara/Cuy-system/issues/25) | **Códigos duplicados responden 500** | Alta | NUC-40, CUY-06, CUY-12 | Reconocer el `23505` dentro del error de Prisma (`P2010`) en un solo lugar y devolver 409 con el registro existente. Afecta a reproductoras, reproductores, razas, categorías, áreas, jaulas y usuarios. |
| [#26](https://github.com/juan745Guevara/Cuy-system/issues/26) | **Fechas imposibles en traslados y pesajes** | Media | NUC-39 | Usar `isValidDateStr` en `movements.service.ts` (traslado y transferencia) y en `weighings.service.ts`, con su prueba. |
| [#27](https://github.com/juan745Guevara/Cuy-system/issues/27) | **Población a una fecha** | Media | NUC-28 | Calcular con la fecha de nacimiento o de ingreso, no con la de carga. Ya estaba anotado en el issue #5 como mejora sin issue. |
| [#28](https://github.com/juan745Guevara/Cuy-system/issues/28) | **Consolidado por especie** | Baja | NUC-32 | Filtro por especie y enlace a cada granja. |
| [#29](https://github.com/juan745Guevara/Cuy-system/issues/29) | **Plazos del ciclo en uso** | Media | CUY-02, CUY-17 | Pantalla que muestre la propuesta de cambio de categoría (`transitions`) para confirmarla, y empadre que lea `edad_empadre`. Esperar #11 para el valor del destete. |
| [#30](https://github.com/juan745Guevara/Cuy-system/issues/30) | **Categoría al registrar reproductores** | Baja | CUY-06, CUY-12 | Asignar reproductora o reproductor en el backend al dar de alta. |
| [#31](https://github.com/juan745Guevara/Cuy-system/issues/31) | **Fecha del resultado del ciclo** | Baja | CUY-10 | Guardar la fecha de vacía, aborto o murió en `empadre_hembras`. |
| [#32](https://github.com/juan745Guevara/Cuy-system/issues/32) | **Pesos del empadre en el historial** | Baja | CUY-16 | Pasar `peso_antes` y `peso_despues` a `pesajes` del macho. |

## Registro de correcciones desde la revisión anterior

| Issue | Historias | Corrección |
|---|---|---|
| #5 | NUC-26, NUC-27, NUC-41 | Ventas y mortalidades dan de baja a los animales elegidos; la anulación los devuelve; lo anulado deja de contar. |
| #6 | CUY-09 | Un solo destete por parto, también con dos envíos simultáneos. |
| #7 | CUY-09, CUY-19 | Destino y peso por cría al destetar; la mortalidad queda ligada al animal. |
| #8 | CUY-08, NUC-29, CUY-18 | Nacidos muertos a mortalidad neonatal; balance mensual con el mismo criterio. |
| #9 | CUY-09, NUC-15, NUC-18, NUC-19 | Traslado del destete en el historial; capacidad y área con las reglas de Movimientos. |
| #10 | NUC-33, CUY-18 | Enlace de la alerta «sin preñez». |
| #13 | RNF-21 | Pruebas de las reglas de negocio y ejecución en cada pull request. |
| #24 a #32 | Ver la tabla anterior | #24 con el PR #34; #25 a #32 con los PR #38 a #46. |
| #37 | CUY-06, CUY-12 | Códigos UH y UM automáticos, únicos y sin repetir aunque el animal ya no exista. |
| #45 | Todas las de la API | Los ids de la URL se validan (`IdPipe`): un id que no es número responde 400, y ninguna ruta responde 500 con un id inexistente (probado en `ids-de-ruta.integration.test.ts`). |
| #48 | RNF de interfaz | Mensajes del backend y textos de pantalla en español, «hoy» en hora de Lima, helpers compartidos, componente Hub y rutas en un solo lugar. |
| Sin issue (PR #52) | NUC-33, NUC-34, NUC-36 | La pantalla de Alertas mostraba cada alerta dos veces y tenía estados que no se guardaban. Los Excel tenían los encabezados en inglés. |
| Sin issue | NUC-37 | Granja y especie en el encabezado de los Excel. |
| Sin issue | CUY-07, CUY-17 | El empadre no aplicaba la edad mínima ni la regla del último parto: la fecha llegaba de la base como `Date` y se comparaba como texto. Una hembra con partos no podía volver a empadrarse. Ahora se prueba contra la base (`pesos-empadre.integration.test.ts`). |
| Sin issue | Toda la API | Sin sesión, las rutas de granja responden 401 «Inicie sesión» en vez de pedir la especie. Los errores llevan todos los detalles que manda el servicio (por ejemplo, la edad mínima del empadre). |
| Sin issue | NUC-21, CUY-06, CUY-12, CUY-16 | El pesaje individual y la configuración de rangos respondían 500 (columnas `min_gramos`/`max_gramos` inexistentes). Registrar una reproductora o un reproductor con fecha de nacimiento también respondía 500; ahora la fecha se valida. Esta revisión los había dado por cumplidos sin probarlos contra la base. |
| [#12](https://github.com/juan745Guevara/Cuy-system/issues/12) | NUC-03, RNF-14 | Nueva vista `/flujo` con las fases Crianza, Reproducción y Ventas, sus contadores del mes y un acceso a cada pantalla. El resumen contaba partos como nacimientos, sumaba los machos a las reproductoras y seguía contando como preñadas a las hembras que ya habían parido; ahora usa el mes de la zona de la granja. |
| Sin issue | CUY-17, CUY-20 | Revisión de todas las pantallas. La primera visita de una granja a Ranking respondía 500: el ranking y su configuración se pedían a la vez y ambos intentaban crearla. Plazos del ciclo muestra el nombre y el significado de cada plazo, y el backend rechaza plazos fuera de 1 a 365 días. Se quitaron códigos internos y restos en inglés de Movimientos, Inventario, Catálogos, Buscar y Panel. Pendientes: [#60](https://github.com/juan745Guevara/Cuy-system/issues/60) y [#61](https://github.com/juan745Guevara/Cuy-system/issues/61). |
| [#60](https://github.com/juan745Guevara/Cuy-system/issues/60) | RNF-11, CUY-08 | Cada campo de los formularios tiene su etiqueta visible encima (componente `Campo`), con asterisco en los obligatorios; los placeholders quedan como ejemplos. Los filtros y buscadores llevan un nombre para el lector de pantalla. En Partos el empadre se elige de una lista con los empadres de la hembra (fecha y macho) en vez de escribir su número. Una prueba (`etiquetas.test.mjs`) falla si una pantalla agrega un campo sin etiqueta. |
| [#64](https://github.com/juan745Guevara/Cuy-system/issues/64) | RNF-11, NUC-12 | Las listas tienen la misma barra de filtros (`BarraFiltros`), con el número de resultados y «Limpiar filtros (n)» cuando hay alguno activo. Los filtros se aplican al momento (la búsqueda espera a que se deje de escribir) y se recuerdan al volver a la pantalla. Animales ya no necesita el botón «Filtrar». Ventas, Mortalidad, Partos, Destetes, Sanidad, Auditoría, Pesajes y los movimientos recientes se acotan por fechas. Usuarios se filtra por rol y estado, y Jaulas por área. La auditoría filtra las fechas en el servidor (`auditoria-fechas.integration.test.ts`). |
| [#11](https://github.com/juan745Guevara/Cuy-system/issues/11) | CUY-17, CUY-18 | El aviso de destete pasa de 14 a 15 días. Es el plazo del proceso de la unidad (BPMN «¿Se cumplieron los 15 días?», CU-04 y la entrega 01); el 14 era una propuesta sin confirmar. En las fichas (`HEMBRAS REGISTRO INDIVIDUAL.xlsx`) la mediana real es de 21 días: el aviso marca la meta y la alerta aparece vencida si se pasa. Las granjas con el 14 de fábrica pasan a 15; si una granja guardó su propio valor, se respeta. |
| [#61](https://github.com/juan745Guevara/Cuy-system/issues/61) | CUY-07, CUY-12 | Según RF-53 y CUY-12 y las fichas de machos (solo 1 de 15 tiene fecha de nacimiento y ninguna anota jaula), el alta del reproductor sigue sin exigir fecha ni jaula; la reproductora sigue exigiendo jaula (RF-47). Antes el empadre no revisaba la edad del macho, aunque la tuviera. Ahora el macho y las hembras deben tener la edad mínima, y si a alguno le falta la fecha de nacimiento el sistema pide confirmar su edad y lo anota en la auditoría. |
