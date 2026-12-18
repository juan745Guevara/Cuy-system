# SISTEMA DE GESTIÓN Y TRAZABILIDAD DEL CICLO PRODUCTIVO DE CUYES

**Documento de Diseño Detallado de Software** · Diseño Detallado de Software · 2026-II

---

# Introducción

## Descripción del caso de negocio

### Contexto y problemática

El Laboratorio de Crianza de Cuyes de la Facultad de Zootecnia de la Universidad Nacional Agraria de la Selva (UNAS, Tingo María) cumple un doble rol: es centro de investigación y mejoramiento genético de líneas cárnicas y prolíficas, y unidad de producción que abastece a la comunidad universitaria y al mercado local.

El control de nacimientos, destetes, empadres, sanidad, pesajes y ventas se lleva en cuadernos de campo y hojas de Excel aisladas. La revisión de los registros históricos de la unidad evidencia cinco problemas:

| Problema | Evidencia en los registros | Consecuencia |
|-------------|---------------------------------------|---------------------------------|
| Registros duplicados y desarticulados | Cada evento se anota a mano y se transcribe a varias plantillas no vinculadas (partos, mortalidad, reproductoras, inventario). | Hasta 40 % del tiempo operativo en transcripción y errores recurrentes. |
| Datos sin validación | Fechas imposibles y un mismo animal con varias grafías (`UM24`, `UM 24`, `Uum24`); estados en texto libre. | Imposible consolidar automáticamente. |
| Pérdida de trazabilidad | La genealogía y los partos de cada hembra están dispersos en celdas. | No se controla el tope de 6 partos ni la gestación de ~67 días. |
| Inventario físico ≠ lógico | Movimientos, nacimientos, muertes y ventas se registran con retraso. | Diferencias sistemáticas entre el conteo en pozas y las existencias. |
| Ventas sin conciliar | El pago se hace en la caja externa de la UNAS y no se valida la serie y número del comprobante contra el inventario. | Riesgo de vender animales no disponibles o de no cuadrar ingresos y bajas. |

La solución es **Cuy-System**, una plataforma web que centraliza el ciclo productivo completo —nacimiento, destete, recría, engorde, reproducción y salidas por venta, descarte o mortalidad— y automatiza la venta: verifica disponibilidad, exige el comprobante de la caja externa y descuenta el inventario en la misma operación.

### Procesos de negocio AS-IS

La operación se modela en dos niveles BPMN: un macroproceso (Nivel 0) y tres subprocesos operativos (Nivel 1) con dos roles internos —**Encargada del criadero** (operación diaria) e **Ingeniera Zootecnista** (supervisión y planificación)— y un actor externo, el **Cliente**.

![Figura 1. Macroproceso AS-IS de producción y salidas (Nivel 0)](img/2feb6a6f0749.png){ width=6.2in }

Todo animal entra al nacer y pasa por lactancia (15 días), destete, recría y engorde. Al final se decide su destino: **reproducción** (sus crías vuelven a crianza), **venta** (engorde comercial o reproductoras descartadas) o **baja por mortalidad**.

| Subproceso | Objetivo | Reglas de negocio clave |
|------------------|--------------------------------|--------------------------------------|
| Crianza y control | Controlar crecimiento, sanidad, traslados y aforo de jaulas hasta el destino productivo. | Destete a los 15 días; traslado validando capacidad de la jaula; inventario físico y reporte mensual. |
| Reproducción y empadre | Planificar empadres, seguir la gestación, registrar partos y renovar el plantel. | Edad mínima 3 meses; 1 macho por 5–8 hembras; gestación de ~67 días; máximo 6 partos por hembra. |
| Comercialización y ventas | Respaldar cada salida comercial con stock verificado, pago en caja UNAS y baja inmediata del inventario. | El criadero no cobra; toda venta exige serie y número del comprobante oficial. |

![Figura 2. Subproceso AS-IS: crianza y control de cuyes (Nivel 1)](img/d1040538635f.png){ width=6.2in }

![Figura 3. Subproceso AS-IS: ciclo reproductivo y empadre (Nivel 1)](img/db9550de42ce.png){ width=6.2in }

![Figura 4. Subproceso AS-IS: comercialización y ventas (Nivel 1)](img/baa8bdc45773.png){ width=6.2in }

### Del proceso manual (AS-IS) a la solución (TO-BE)

| Aspecto | AS-IS (cuadernos y Excel) | TO-BE (Cuy-System) |
|-------------|----------------------------------|----------------------------------------|
| Identificación y genealogía | Códigos con grafías variables; genealogía reconstruida a mano. | Código normalizado y único por granja; pedigrí de tres generaciones en la ficha del animal. |
| Empadre y gestación | Fecha probable de parto calculada a mano. | Parto proyectado a 67 días y alertas en el panel. |
| Tope de 6 partos | Celda pintada de rojo "si se recuerda". | Conteo automático de partos: una hembra con 6 partos no puede volver a empadrarse y se marca para descarte. |
| Destete y aforo | Días contados a mano; sobrecupo inadvertido. | Alerta de destete pendiente (15 días, configurable) y validación de capacidad al reubicar animales, con confirmación explícita. |
| Sanidad | Fechas de desparasitación de memoria. | Historial clínico por animal, jaula o área y lista de tratamientos en curso con su fecha de término. |
| Ventas | Recibo revisado a ojo; inventario descontado a fin de mes. | Serie y número obligatorios, sin duplicados, y baja del inventario en la misma transacción. |
| Inventario y reportes | Informe mensual con hasta 5 días de demora; el conteo en pozas no se contrasta con los registros. | Inventario calculado al momento, conteo físico por jaula con la diferencia frente a lo registrado y exportación a Excel con las plantillas oficiales. |

## Objetivos del sistema

### Objetivo general

Implementar una plataforma web modular que gestione y dé trazabilidad al ciclo productivo de los cuyes del laboratorio de la UNAS —nacimiento, destete, recría, engorde, reproducción y salida— reduciendo el tiempo administrativo y entregando información oportuna para las decisiones técnicas.

### Objetivos específicos

1. **Trazabilidad individual:** código único por cuy con raza, sexo, camada de origen y genealogía.
2. **Ciclo reproductivo:** registrar empadres, proyectar el parto a 67 días y registrar partos con crías vivas, muertas y pesos.
3. **Desarrollo y pesaje:** registrar destetes y pesajes periódicos, con promedios y rangos por categoría.
4. **Jaulas y movimientos:** controlar capacidad y ocupación, registrar cada traslado y advertir el sobrecupo.
5. **Sanidad:** documentar tratamientos preventivos y curativos (producto, dosis, responsable y duración).
6. **Salidas:** registrar ventas vinculadas al comprobante de la caja externa, descartes y mortalidad.
7. **Inventario:** calcular la población por área, categoría y mes a partir de los eventos registrados, y conciliarla con el conteo físico de cada jaula.
8. **Indicadores y reportes:** panel con indicadores productivos y exportación a Excel en el formato de la unidad.

## Alcance y limitaciones

**Incluye:**

- Identificación y genealogía de animales; estructura granja → área → jaula con capacidad y ocupación.
- Empadres, partos, destetes, pesajes, sanidad, movimientos internos y traslados entre granjas.
- Ventas con comprobante externo, descartes y mortalidad, con anulación justificada.
- Inventario con conteo físico por jaula, alertas, ranking de reproductores, panel de indicadores y reportes `.xlsx`.
- Seguridad: autenticación JWT, cinco roles (superadmin, admin, encargado, supervisor y auxiliar), acceso por granja y bitácora de auditoría.

**No incluye:**

- Pasarela de pagos ni facturación electrónica (SUNAT): el cobro lo realiza la caja de la UNAS.
- Inventario de insumos (forraje, concentrado, botiquín) y contabilidad de costos.
- Aplicación móvil nativa: se usa la web adaptable a teléfono y tableta.
- Otras especies: la arquitectura las admite como módulos nuevos, pero solo se implementa el de cuyes.

# Modelo del dominio

## Modelo conceptual del dominio

El modelo conceptual describe **qué conceptos existen en la crianza de cuyes y cómo se relacionan**, sin detalles de implementación; su traducción a tablas se presenta en el Diseño de datos (sección 4). Se organiza en cuatro vistas.

![Figura 5. Modelo conceptual: alojamiento, razas e identificación](img/0a9aa0521d6f.png){ width=6.19in }

![Figura 6. Modelo conceptual: reproducción, camadas y genealogía](img/a1b1ba5f5055.png){ width=5.61in }

![Figura 7. Modelo conceptual: destete, crecimiento y sanidad](img/b3d07b110490.png){ width=6.2in }

![Figura 8. Modelo conceptual: salidas del criadero e inventario](img/c8d3d905e494.png){ width=6.2in }

Los atributos de cada concepto figuran en los diagramas; la tabla resume su significado en el negocio.

| Concepto | Significado en el negocio |
|----------------|----------------------------------------------------------|
| CUY | Animal individual: identidad, genealogía (madre y padre), ubicación y estado zootécnico. |
| RAZA | Línea genética del catálogo (Perú, Andina, Inti, Tipo 2–4, línea criolla negra). |
| JAULA | Poza de alojamiento con capacidad, etapa y conteo por sexo; base del control de sobrecupo. |
| MOVIMIENTO_JAULA | Traslado de un cuy entre jaulas con fecha y motivo. |
| EMPADRE / DETALLE_EMPADRE | Lote de apareamiento: un macho y sus hembras participantes. |
| PARTO | Fin de la gestación de una hembra, asociado al empadre que lo originó. |
| NACIMIENTO / CAMADA | Crías de un parto, con vivos, muertos y desglose por sexo. |
| SELECCION_REPRODUCTOR | Elección de un animal como reproductor de reemplazo. |
| DESTETE | Separación de la madre con edad, peso y jaula de recría. |
| PESO | Control biométrico individual o muestral. |
| SANIDAD | Atención preventiva o curativa con diagnóstico, medicamento, dosis y responsable. |
| VENTA | Salida comercial respaldada por la serie y número del comprobante de la caja UNAS. |
| DESCARTE | Retiro planificado de reproductores al fin de su vida útil. |
| MORTALIDAD | Baja por muerte con causa y circunstancias. |
| INVENTARIO | Conteo físico por jaula contrastado con las existencias del sistema. |

## Casos de uso principales

| Código | Caso de uso | Actor principal | Objetivo |
|--------|----------------------------------|---------------------|----------------------------------------|
| CU-01 | Registrar nacimiento y generar camada | Encargado | Registrar el parto y dar de alta a cada cría vinculada a sus progenitores. |
| CU-02 | Registrar empadre y seguimiento | Encargado | Formar el lote macho–hembras y proyectar el parto a 67 días. |
| CU-03 | Gestionar y registrar venta | Encargado / Cliente | Vender con stock verificado, comprobante externo y baja del inventario. |
| CU-04 | Registrar destete | Encargado | Pasar las crías a recría y a la jaula de su sexo. |
| CU-05 | Registrar atención sanitaria | Encargado / Auxiliar | Registrar tratamientos preventivos o curativos. |
| CU-06 | Conciliar inventario físico | Encargado (el supervisor consulta) | Contrastar el conteo en jaulas con las existencias del sistema. |
| CU-07 | Registrar descarte o mortalidad | Encargado | Dar de baja definitiva a un animal de la población activa. |

![Figura 9. Diagrama general de casos de uso y actores](img/f0d325dff93a.png){ width=3.54in }

![Figura 10. Casos de uso del ciclo productivo y reproductivo](img/c4e4aa11e037.png){ width=6.2in }

![Figura 11. Casos de uso de ventas y salidas definitivas](img/08e00dbf0cd3.png){ width=6.2in }

![Figura 12. Casos de uso de sanidad, jaulas, inventario y reportes](img/84c69c55410e.png){ width=6.2in }

Las especificaciones describen el comportamiento implementado y siguen un mismo formato: actor, condiciones previas y posteriores, flujo principal y flujos alternativos. Todas las operaciones exigen sesión iniciada, se limitan a la granja activa, se ejecutan en una transacción y quedan registradas en la bitácora de auditoría; por eso esas condiciones no se repiten en cada caso.

### CU-01. Registrar nacimiento y generar camada

| Elemento | Detalle |
|--------------|--------------------------------------------------------|
| Actor | Encargado del área de cuyes (también el admin) |
| Precondiciones | La madre es una hembra activa de la granja; opcionalmente pertenece a un empadre. |
| Postcondiciones | Parto registrado; si viene de un empadre, la hembra queda con resultado *preñez*; la madre pasa a la categoría reproductora; cada cría viva se da de alta como animal activo, categoría gazapo, con la raza y la jaula de la madre y vinculada al parto (genealogía); los pesos al nacer quedan como primer pesaje. |

**Flujo principal**

1. El encargado abre *Registrar parto* y elige la madre y, si corresponde, el empadre.
2. Ingresa la fecha, las crías vivas por sexo, las muertas y hasta tres pesos por sexo.
3. Guarda; el sistema genera el código de cada cría (código de la madre + número de parto + sexo y número, por ejemplo `U101-P35-M1`), registra todo en una sola transacción y muestra la camada con su peso promedio.

**Flujos alternativos**

- **FA-1.1** Fecha inválida o futura: se rechaza indicando el campo (400).
- **FA-1.2** No se indicó ninguna cría viva ni muerta: se rechaza.
- **FA-1.3** La madre no existe, no es hembra o no está activa: se rechaza.

### CU-02. Registrar empadre y seguimiento reproductivo

| Elemento | Detalle |
|--------------|--------------------------------------------------------|
| Actor | Encargado del área de cuyes (también el admin) |
| Precondiciones | Macho y hembras activos de la granja. |
| Postcondiciones | Empadre registrado con sus hembras en estado *abierto*. El panel muestra la alerta de parto próximo a los 67 días, la de preñez sin confirmar a los 30 días y la de hembra disponible para un nuevo empadre (plazos configurables). |

**Flujo principal**

1. Abre *Nuevo empadre* y elige la jaula, el macho reproductor y las hembras.
2. Indica la fecha de inicio y, al cierre, cuántas hembras quedaron preñadas.
3. Guarda; el sistema valida las reglas zootécnicas de cada hembra y registra el empadre.
4. Durante la gestación registra el resultado de cada hembra (preñez, vacía, aborto o muerte) y cierra el empadre indicando la jaula de retorno del macho.

**Flujos alternativos**

- **FA-2.1** Fecha inválida o futura: se rechaza (400).
- **FA-2.2** Hembra con menos de 3 meses de edad: se rechaza indicando la hembra.
- **FA-2.3** Hembra con 6 partos: se rechaza y se indica que debe descartarse.
- **FA-2.4** Fecha anterior al último parto de la hembra: se rechaza.
- **FA-2.5** Macho o hembra inexistente, de otro sexo o inactivo: se rechaza.

### CU-03. Gestionar y registrar venta de cuyes

| Elemento | Detalle |
|--------------|--------------------------------------------------------|
| Actores | Encargado del área de cuyes (principal); Cliente y Caja UNAS (externos) |
| Precondiciones | Solicitud del cliente; existen animales activos (o marcados como descarte) para vender. |
| Postcondiciones | Venta registrada con tipo, serie y número de comprobante; los animales vendidos quedan en estado `baja_venta` con fecha y motivo; el inventario los descuenta. |

**Flujo principal**

1. El cliente solicita cuyes; el encargado consulta la disponibilidad por categoría o elige el animal.
2. Acuerdan cantidad y precio; el cliente paga en la caja de la UNAS y vuelve con el comprobante.
3. El encargado verifica el comprobante (importe, sello y fecha).
4. Registra la venta individual o por lote —o la venta agrupada de descartes— con el tipo, la serie y el número del comprobante.
5. El sistema valida los datos, la población disponible, que el comprobante no se haya usado antes y que el animal siga activo; registra la venta y la baja en la misma transacción. Se entregan los cuyes.

**Flujos alternativos**

- **FA-3.1** La cantidad supera la población disponible de la categoría: se rechaza indicando cuántos hay.
- **FA-3.2** Falta el tipo, la serie o el número del comprobante: se rechaza indicando el dato (400).
- **FA-3.3** El comprobante ya se usó en otra venta no anulada (de cualquier granja): se rechaza (409) indicando la venta previa.
- **FA-3.4** El animal fue vendido, murió o se descartó mientras tanto: se rechaza (409) y se elige otro.
- **FA-3.5** En la venta de descartes, algún animal no está marcado como descarte: se rechaza toda la operación.
- **FA-3.6** Venta registrada por error: el admin la anula con motivo desde Auditoría; el comprobante vuelve a quedar disponible.

### CU-04. Registrar destete

| Elemento | Detalle |
|--------------|--------------------------------------------------------|
| Actor | Encargado del área de cuyes (también el admin) |
| Precondiciones | Existe el parto con crías vivas. |
| Postcondiciones | Destete registrado; las crías pasan a la categoría recría y a la jaula de recría de su sexo; los pesos quedan como pesaje; las crías muertas antes del destete se dan de baja. |

**Flujo principal**

1. Elige el parto (camada) a destetar; el panel lo sugiere con la alerta de destete pendiente (15 días, configurable).
2. Indica la fecha, los destetados por sexo, los muertos, los pesos y la jaula de recría de machos y de hembras.
3. Guarda; el sistema actualiza la categoría y la jaula de cada cría en una transacción.

**Flujos alternativos**

- **FA-4.1** Fecha inválida, futura o anterior al parto: se rechaza (400).
- **FA-4.2** Destetados más muertos superan las crías nacidas vivas: se rechaza.
- **FA-4.3** El parto no existe en la granja: se rechaza (404).

### CU-05. Registrar atención y tratamiento sanitario

| Elemento | Detalle |
|--------------|--------------------------------------------------------|
| Actor | Encargado del área de cuyes o auxiliar (también el admin) |
| Precondiciones | El destino del tratamiento existe: un animal, varios animales, una jaula o un área. |
| Postcondiciones | Tratamiento registrado *en curso* con su fecha de término (inicio + duración); al finalizar se cierra con una observación. Queda en el historial clínico de cada animal. |

**Flujo principal**

1. Elige el destino del tratamiento (animal, varios animales, jaula o área); el sistema obtiene los animales involucrados.
2. Indica tipo (preventivo o curativo), producto, dosis, vía, diagnóstico, responsable, fecha de inicio y duración en días.
3. Guarda; el sistema calcula la fecha de término y lo lista entre los tratamientos en curso.
4. Al terminar, registra el cierre con su motivo.

**Flujos alternativos**

- **FA-5.1** Falta producto, fecha de inicio o duración, o el tipo no es preventivo ni curativo: se rechaza.
- **FA-5.2** Fecha de inicio futura o duración menor o igual a cero: se rechaza (400).

### CU-06. Realizar toma y conciliación de inventario físico

| Elemento | Detalle |
|--------------|--------------------------------------------------------|
| Actor | Encargado del área de cuyes (también el admin); el supervisor consulta el resultado |
| Precondiciones | La jaula está activa en la granja. |
| Postcondiciones | Conteo registrado junto con lo que el sistema tenía en ese momento; la diferencia y el peso promedio de la muestra se calculan al consultar. |

**Flujo principal**

1. Elige la fecha y la jaula; el sistema muestra los machos y las hembras registrados en ella.
2. Ingresa los machos y las hembras contados y, opcionalmente, tres pesos de muestra; el sistema muestra la diferencia en el momento.
3. Guarda; el conteo aparece en el historial con la diferencia resaltada.

**Flujos alternativos**

- **FA-6.1** Faltan animales (diferencia negativa): las observaciones son obligatorias.
- **FA-6.2** Conteo no entero o negativo, o peso menor o igual a cero: se rechaza indicando el campo.
- **FA-6.3** Fecha futura o jaula de otra granja: se rechaza (400 / 404).

### CU-07. Registrar descarte zootécnico o mortalidad

| Elemento | Detalle |
|--------------|--------------------------------------------------------|
| Actor | Encargado del área de cuyes (también el admin), tanto en mortalidad como en el descarte desde el ranking |
| Precondiciones | El animal sigue en la población (activo o marcado como descarte). |
| Postcondiciones | Mortalidad: registro con causa y animal en `baja_muerte`. Descarte: animal en estado `descarte`, listo para la venta de descartes (CU-03). |

**Flujo principal (mortalidad)**

1. Registra la fecha, la causa y el animal, o la cantidad y categoría si es un lote.
2. El sistema registra la mortalidad y da de baja al animal en la misma transacción.

**Flujo principal (descarte)**

1. Desde el ranking de reproductores, marca un animal como *descarte* (fin de vida productiva, por ejemplo al llegar a 6 partos).
2. El sistema cambia su estado, deja una nota y lo muestra en la lista de descartes para la venta.

**Flujos alternativos**

- **FA-7.1** El animal ya fue vendido o murió: se rechaza (409) para evitar una doble baja.
- **FA-7.2** La cantidad de un lote supera la población de la categoría: se rechaza indicando cuántos hay.
- **FA-7.3** Mortalidad registrada por error: el admin la anula con motivo desde Auditoría.

## Glosario de términos del negocio

| Término | Definición |
|----------------|----------------------------------------------------------|
| Cuy (*Cavia porcellus*) | Roedor doméstico andino criado para investigación, mejora genética y carne; entidad central del sistema. |
| Código único | Identificador normalizado de cada animal dentro de su granja; se compara sin espacios ni diferencias de mayúsculas. |
| Jerarquía | Organización especie → granja → área → jaula → animal. |
| Granja | Unidad de crianza de una sola especie; cada usuario opera solo en las granjas asignadas. |
| Área | Agrupación de jaulas con un propósito (maternidad, recría, engorde, empadre). |
| Jaula / poza | Alojamiento con capacidad máxima; el exceso es **sobrecupo** y exige confirmación. |
| Raza | Línea genética: Perú (crecimiento), Andina (prolificidad), Inti, Tipo 2–4 y línea criolla negra. |
| Categoría / etapa | Fase productiva del animal: gazapo, recría, engorde, reproductor, reemplazo o venta. |
| Gazapo | Cría desde el nacimiento hasta el destete. |
| Destete | Separación de la madre a los 15 días con registro de peso y jaula de recría. |
| Recría / engorde | Desarrollo tras el destete y alimentación final hasta el peso comercial. |
| Empadre | Apareamiento de un macho con 5 a 8 hembras aptas en una jaula. |
| Gestación | Desarrollo embrionario; dura ~67 días. |
| Parto / camada | Alumbramiento de una hembra y conjunto de crías nacidas en él. |
| Reproductor / reemplazo | Animal del plantel de cría / animal seleccionado para sustituir a un reproductor descartado. |
| Pesaje | Peso en gramos, individual o por lote, comparado con el rango de su categoría. |
| Sanidad | Tratamiento preventivo (desparasitación, vitaminas) o curativo, con producto, dosis y duración. |
| Descarte | Salida planificada de un reproductor improductivo (6 partos, baja fertilidad, lesiones). |
| Mortalidad | Baja por muerte con fecha, jaula y causa. |
| Venta | Salida comercial respaldada por el comprobante de la caja UNAS (serie y número). |
| Inventario | Población activa calculada a partir de los eventos registrados. |
| Trazabilidad | Capacidad de reconstruir la vida completa de un cuy: genealogía, jaulas, pesajes, sanidad y salida. |
| Alerta | Aviso de un plazo próximo o vencido: parto próximo, destete pendiente, preñez sin confirmar o hembra disponible para empadre (plazos configurables). |

| Término técnico | Definición |
|----------------|----------------------------------------------------------|
| Monolito modular | Una sola aplicación desplegable dividida en módulos con fronteras explícitas. |
| Clean Architecture | Capas concéntricas donde el dominio no depende de frameworks ni de la base de datos. |
| Puerto / adaptador | Contrato abstracto del dominio / implementación concreta (repositorio, controlador REST). |
| Guard | Componente de NestJS que autoriza una petición (token, rol, granja, especie). |
| JWT | Token firmado que identifica al usuario en cada petición (`Authorization: Bearer`). |
| Borrado lógico | Marcar un registro como inactivo o anulado en lugar de eliminarlo. |
| Bitácora de auditoría | Registro de quién hizo qué y cuándo, con el valor anterior y el nuevo. |
| BPMN | Notación estándar para modelar procesos de negocio. |
| API REST | Interfaz HTTP con JSON bajo `/api/v1`; ORM: mapeo objeto-relacional (Prisma). |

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
| Más pruebas de integración que unitarias (114 de 161) | Las de integración necesitan PostgreSQL y son más lentas; las unitarias (47) ya prueban servicios con repositorios falsos, pero no cubren todos los casos de uso. | Extender las pruebas unitarias con puertos falsos a todos los casos de uso. |

## Diagrama de paquetes

Las flechas indican "depende de".

![Figura 13. Paquetes del frontend y sus dependencias](img/02f61cd3c3ef.png){ width=6.2in }

![Figura 14. Paquetes del backend y dependencias entre módulos](img/91d142c290db.png){ width=5.69in }

![Figura 15. Estructura interna de un módulo del backend](img/e4fe7f805bf7.png){ width=5.38in }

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

![Figura 16. Componentes de presentación](img/0f4f0adaf548.png){ width=3.19in }

![Figura 17. Componentes del servidor de API y base de datos](img/2bafc9dd9e29.png){ width=2.27in }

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

![Figura 18. Clases de diseño de los casos de uso CU-01 a CU-03](img/68628d6be5a8.png){ width=6.2in }

![Figura 19. Clases del dominio y del núcleo compartido](img/f5f23f8cdbc2.png){ width=6.2in }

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

![Figura 20. Secuencia de CU-01: registrar parto y generar la camada](img/642269af0f79.png){ width=6.2in }

![Figura 21. Secuencia de CU-02: registrar empadre](img/816cae63d9bc.png){ width=6.2in }

![Figura 22. Secuencia de CU-03: registrar venta](img/c08a7773913e.png){ width=6.2in }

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

# Diseño de datos

## Estrategia de persistencia

### Tipo de almacenamiento elegido

Cuy-System guarda toda su información en una **base de datos relacional PostgreSQL**. Es el único almacén del sistema: no se usan archivos, servicios en la nube ni una segunda base de datos. Los reportes en Excel no se almacenan; se generan en el momento a partir de la base de datos y se entregan al usuario como descarga.

| Decisión | Elección | Motivo principal |
|------------------|----------------------|--------------------------------------------|
| Modelo de datos | Relacional (SQL) | Los datos del criadero están fuertemente relacionados: un parto depende de una madre y de un empadre; una venta da de baja a un animal que ocupa una jaula. |
| Motor | PostgreSQL | Transacciones ACID, restricciones de integridad (`FOREIGN KEY`, `CHECK`, `UNIQUE`), soporte de JSON (`JSONB`) y licencia libre. |
| Acceso desde la aplicación | Prisma ORM + SQL parametrizado (`pg`) | Prisma para operaciones simples con tipos verificados; SQL para consultas de agregación (inventario, reportes) y operaciones de varias tablas. |
| Instancias | Una base de datos para todas las granjas | El volumen es pequeño (ver *Dimensionamiento*) y el aislamiento se resuelve con la columna `id_granja`. |

### Organización lógica de los datos

Las 31 tablas se agrupan igual que los módulos del backend, de modo que cada módulo es dueño de sus datos:

- **Seguridad y estructura** (`platform`): usuarios, granjas, áreas, jaulas (`recintos`) y los catálogos de especies, razas y categorías.
- **Animal y reproducción** (`platform` y `cuyes`): la ficha del animal y los eventos reproductivos (empadres, partos y destetes, con el peso de cada cría).
- **Eventos y salidas**: pesajes, tratamientos, movimientos, mortalidad, ventas y conteos de inventario.
- **Configuración y auditoría**: plazos de alertas, rangos de peso, ponderaciones del ranking, numeración de códigos y la bitácora de auditoría.

Todas las tablas operativas llevan la columna `id_granja`. El backend filtra cada consulta por la granja activa del usuario (cabecera `x-farm-id`), así que varias granjas comparten la misma base sin ver los datos de las demás.

### Gestión del esquema

El esquema se define en un único archivo SQL (`backend/database/schema.sql`) escrito de forma **idempotente**: usa `CREATE TABLE IF NOT EXISTS` y `ADD COLUMN IF NOT EXISTS`, por lo que puede ejecutarse varias veces sin error. Así, instalar el sistema o actualizarlo a una versión nueva es el mismo comando (`npm run db:migrate`). Cuando una versión cambia la forma de una tabla, el mismo archivo renombra las tablas y columnas antiguas, traslada sus datos a la estructura nueva y solo después retira las columnas reemplazadas; todo ocurre en una transacción, de modo que, si algo falla, la base queda como estaba. El archivo `schema.prisma` refleja ese esquema para que el código acceda a las tablas con tipos verificados, y `npm run db:seed` carga los datos iniciales (usuarios base, la especie *cuyes*, sus razas y categorías). La aplicación no modifica el esquema mientras funciona: toda estructura (tablas, columnas, índices y claves foráneas) se declara únicamente en ese archivo.

### Ciclo de vida de los datos

#### Flujo general

Todo dato del sistema recorre el mismo camino: se captura en un formulario, se valida en tres capas, se guarda dentro de una transacción junto con su registro de auditoría, se consulta en pantallas y reportes y, si deja de ser válido, se anula o desactiva en lugar de borrarse.

![Figura 23. Ciclo de vida de un dato en Cuy-System](img/cfb978aab7dc.png){ width=4.84in }

#### Creación

Un registro se crea de dos formas:

- **Alta directa:** el usuario registra un dato independiente, por ejemplo una jaula, un área o un animal comprado.
- **Alta derivada:** un evento crea o cambia otros registros en la misma transacción. Al registrar un **parto** se crea el parto y, por cada cría, un animal nuevo con `id_parto_origen` apuntando a ese parto (así queda su genealogía). Un **destete** ubica a las crías en sus jaulas de recría. Una **venta** o una **mortalidad** cambian el estado del animal. Si cualquier paso falla, la transacción se revierte completa y no quedan datos a medias.

#### Lectura

Las consultas siempre se limitan a la granja activa. Los mismos datos alimentan el panel de indicadores, el inventario (por área, por categoría y resumen mensual), la ficha 360° del animal con su pedigrí, la búsqueda global y los reportes en Excel. Ninguna cifra se guarda precalculada: el inventario se obtiene contando los animales activos y sumando los eventos del periodo, por lo que todas las pantallas muestran siempre el mismo número.

#### Actualización

Las ediciones guardan en la bitácora el estado anterior y el nuevo del registro. El cambio más importante es el **estado del animal**, que sigue el ciclo mostrado en la figura: todo animal nace o ingresa como `activo` y sale de la población por una de tres vías, registrando `fecha_baja` y el motivo.

![Figura 24. Estados de un animal en la base de datos](img/83df877dfb25.png){ width=6.2in }

#### Eliminación

Ningún dato de negocio se borra físicamente; así se conserva la trazabilidad que pide el laboratorio.

- **Desactivación** (`activo` = falso): usuarios, granjas, áreas, jaulas, razas y categorías. El registro deja de aparecer en las listas, pero su historial sigue intacto y puede reactivarse.
- **Anulación** (`anulado` = verdadero más `motivo_anulacion`): ventas y mortalidad. El registro deja de contar en el inventario, pero queda visible como anulado.
- **Única eliminación física:** la tabla puente `usuario_granjas`, que se reemplaza al reasignar las granjas de un usuario. Solo guarda permisos, y el cambio queda registrado en la auditoría.

#### Operaciones por entidad y rol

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

### Justificación de la elección

#### Comparativa SQL vs. NoSQL vs. híbrido

| Criterio | Relacional (PostgreSQL) | NoSQL documental (p. ej. MongoDB) | Híbrido (SQL + NoSQL) |
|----------------------|------------------------|------------------------|------------------------|
| Relaciones del dominio (madre–parto–crías, animal–jaula) | Claves foráneas nativas | Referencias manuales o datos duplicados | Repartidas entre dos motores |
| Operaciones que cambian varias tablas | Transacción ACID única | Limitada; más compleja entre colecciones | Requiere coordinar dos motores |
| Inventario y reportes (agregaciones) | SQL con `JOIN` y `GROUP BY` | Pipelines de agregación más complejos | Posible, con duplicación de datos |
| Datos de estructura variable | `JSONB` cuando se necesita | Natural | Natural |
| Volumen esperado (< 0,5 GB) | Holgado | Holgado | Sobredimensionado |
| Operación y respaldo | Un motor, una copia | Un motor, una copia | Dos motores, dos copias |
| Conocimiento del equipo | Alto (curso de Base de Datos) | Medio | Medio |

#### Decisión

Se elige el **modelo relacional en PostgreSQL**, usando `JSONB` solo para la bitácora de auditoría. El dominio es estructurado y muy relacionado, la exactitud del inventario depende de transacciones atómicas y el volumen es pequeño; un motor NoSQL no aporta ventajas aquí y un modelo híbrido duplicaría la operación y los respaldos sin necesidad. `JSONB` cubre el único caso de datos de estructura variable dentro del mismo motor.

#### Riesgos y mejoras previstas

| Riesgo | Mejora prevista |
|------------------------------|--------------------------------------------------|
| El respaldo depende de que se programe en el servidor | Incluir la tarea programada en la instalación (por ejemplo, en el empaquetado con Docker). |
| El esquema se actualiza con un único archivo | Pasar a migraciones versionadas para registrar cada cambio. |
| `alertas_descarte.id_referencia` no tiene clave foránea | Es intencional (apunta a empadres o partos); la aplicación valida el valor. |
| `audit_log` crece más que el resto | Archivar los años cerrados si supera el umbral definido. |

## Modelo entidad-relación

### Diagrama entidad-relación

El modelo físico tiene **31 tablas**. Para que sea legible se presenta en cuatro vistas que coinciden con la organización lógica descrita en la estrategia de persistencia. En cada vista, las tablas de otras vistas aparecen reducidas a su clave. Por claridad se omiten las columnas de control (`created_by`, `created_at`, `updated_at`) y la relación de cada tabla operativa con `granjas` mediante `id_granja`; todas figuran en el diccionario de datos. Notación: `||` uno, `o|` cero o uno, `o{` cero o muchos.

![Figura 25. MER — Seguridad y estructura](img/95de6a6e181b.png){ width=6.2in }

![Figura 26. MER — Animal y reproducción](img/9e4df5bfaa8b.png){ width=4.53in }

![Figura 27. MER — Eventos y salidas](img/06b5db3452a3.png){ width=6.2in }

![Figura 28. MER — Configuración y auditoría](img/0190229e36a3.png){ width=6.2in }

### Del modelo conceptual al modelo físico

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

### Integridad referencial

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

### Normalización

#### Punto de partida: las planillas de Excel

La unidad registra cada reproductora en una hoja de Excel (planilla *Registro Individual de Cuyes*). El encabezado de la hoja tiene los datos de la hembra —**Código:** U01 · **Jaula:** "Jaula: 01" · **Raza:** Perú · **Particularidades:** "MURIO"— y debajo hay una fila por parto:

| Parto | Macho | Empadre | Nacimiento | Camada | Muertos | Pesos machos (g) | Pesos hembras (g) | Destete |
|-------|-------|---------|-----------|--------|--------|-----------|-----------|---------|
| 1 | M12 | 10/01/25 | 18/03/25 | 3 | 0 | 120, 115 | 110 | 02/04/25 |
| 2 | M12 | 05/04/25 | 11/06/25 | 2 | 1 | 125 | — | 26/06/25 |

Esta estructura tiene los problemas clásicos de una relación sin normalizar: celdas con varios valores ("120, 115"), texto mezclado con datos ("Jaula: 01"), una hoja distinta por hembra en lugar de una tabla común, y datos del macho y de la fecha de empadre que se repiten en las hojas de todas las hembras del mismo lote.

#### Primera forma normal (1FN)

*Regla: cada celda contiene un solo valor y no hay grupos repetidos.*

- Cada parto pasa a ser una fila de la tabla `partos`, en lugar de columnas repetidas en la hoja de la hembra.
- "Jaula: 01" se separa en una referencia a la jaula (`id_recinto`); las particularidades, que son varias notas fechadas, pasan a `animal_particularidades`.
- Las hembras de un empadre se registran una por fila en `empadre_hembras`.
- "120, 115" pasa a una fila por cría en `parto_pesos`, identificada por el parto, el sexo y el orden. El mismo diseño se usa en `destete_pesos` y, para las muestras de un conteo, en `conteo_pesos`. Antes eran columnas numeradas (`peso_m1`, `peso_m2`, `peso_m3`…): un grupo repetido que dejaba celdas vacías y limitaba la camada a tres crías por sexo.

#### Segunda forma normal (2FN)

*Regla: todo atributo depende de la clave completa.*

Si un parto se identificara por *(código de hembra, número de parto)*, la raza y la jaula dependerían solo de la hembra, no del parto. Por eso esos datos se trasladan a `animales`, y cada tabla usa una clave sustituta (`id`) con las referencias necesarias. Las tablas puente (`usuario_granjas`, `empadre_hembras`) no llevan clave sustituta: su clave primaria es la pareja (`id_usuario`, `id_granja`) o (`id_empadre`, `id_hembra`), y sus únicos atributos propios, como `resultado`, dependen de la pareja completa. Lo mismo ocurre en las tablas de pesos: `peso_gramos` depende del parto, el sexo y el orden a la vez, no de una parte de la clave.

#### Tercera forma normal (3FN)

*Regla: ningún atributo depende de otro atributo que no sea la clave.*

- El macho y la fecha de empadre dependen del **empadre**, no del parto: se guardan en `empadres` y el parto solo referencia `id_empadre`.
- El nombre de la raza depende de la raza, y la especie de la raza depende de la raza: catálogos `razas`, `categorias` y `especies`.
- La edad, el total de la camada y la diferencia de un conteo se calculan a partir de otros campos, por lo que no se almacenan. Por ejemplo, la diferencia de `conteos_inventario` se obtiene restando lo registrado de lo contado.
- La cantidad de hembras y de preñadas de un empadre se cuenta en `empadre_hembras`, y el peso promedio de una camada o de una muestra se obtiene de sus pesos. Guardarlos en el padre permitía que el número escrito a mano contradijera el detalle.
- El peso del macho antes y después del empadre depende del **pesaje**, no del empadre: `empadres` solo referencia los dos pesajes, y el historial del animal y el empadre muestran siempre el mismo valor.
- El cierre de un empadre era una marca dentro del texto de `notas`; ahora es el atributo `estado` (*abierto* o *cerrado*), con sus valores controlados por la base.

#### Desnormalizaciones controladas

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

## Modelo NoSQL (si aplica)

### Aplicabilidad

No se utiliza una base de datos NoSQL. El núcleo del negocio exige relaciones obligatorias (madre–parto–crías, animal–jaula), transacciones que cambian varias tablas a la vez y reportes que cruzan datos. Un modelo de documentos tendría que duplicar esas relaciones dentro de cada documento y mantenerlas sincronizadas por código, justamente el problema que el sistema busca eliminar. La comparación completa está en *Justificación de la elección*.

### Componente semiestructurado: la bitácora de auditoría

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

## Diccionario de datos

### Convenciones

- **Idioma y forma:** tablas y columnas en español, en minúsculas y separadas por guion bajo. Solo quedan en inglés los nombres técnicos `audit_log`, `created_by`, `created_at` y `updated_at`, que son los habituales para ese fin.
- **Tablas:** en plural (`partos`, `mortalidades`). Las tablas hijas llevan al padre en singular (`parto_pesos`, `venta_animales`) y las de configuración empiezan con `config_`.
- **Claves:** `id` autoincremental (`SERIAL`), salvo en las tablas puente y de detalle, cuya clave primaria es compuesta. Las claves foráneas son `id_` más la tabla en singular (`id_recinto`) o el papel que cumple el registro (`id_macho`, `id_hembra`, `id_recinto_origen`).
- **Fechas:** la fecha propia de un evento se llama `fecha`; las demás llevan apellido (`fecha_nacimiento`, `fecha_resultado`). Se guardan en `DATE`, y las de control en `TIMESTAMP`.
- **Sexo:** sufijos `_m` (machos) y `_h` (hembras) en todos los conteos.
- **Pesos y ponderaciones:** `peso` se usa solo para gramos, con `NUMERIC(10,2)`; la importancia de un criterio del ranking es `ponderacion_`.
- **Estado lógico:** siempre `activo` (catálogos y estructura) o `anulado` (ventas y mortalidades).
- **Auditoría:** `created_by` y `created_at` van en las tablas donde el usuario registra hechos (partos, pesajes, ventas…); `updated_at`, en las que guardan el estado vigente de algo y se corrigen con el tiempo (usuarios, granjas, áreas, jaulas, animales, empadres, rangos y ranking). Quién hizo cada cambio, y el valor anterior, queda siempre en `audit_log`.

### Tablas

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

## Dimensionamiento de almacenamiento

### Línea base: datos reales de la unidad

El dimensionamiento parte de los registros de la propia unidad (planillas de inventario e individuales):

| Indicador | 2025 | 2026 (enero–julio) |
|------------------------------|------------|--------------------|
| Nacimientos | 929 | 949 (≈ 1 630 proyectados al año) |
| Bajas por mortalidad | 352 | 238 |
| Ventas (animales) | 327 | 633 |
| Población al cierre | 494 | 572 (a julio) |
| Reproductoras / reproductores | ≈ 245 / ≈ 43 | — |
| Histórico en planillas | 396 fichas de hembras y 806 ciclos registrados (629 camadas con crías; el resto, vacías y abortos) | — |

### Estimación por tabla (una granja, por año)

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

### Crecimiento

| Escenario | Año 1 | Año 3 | Año 5 |
|--------------------------------------|----------|----------|----------|
| Base: 1 granja (datos + 30 % de índices) | 30 MB | 89 MB | 148 MB |
| Expansión: 3 granjas o especies | 89 MB | 267 MB | 445 MB |

La tabla `audit_log` concentra cerca del 90 % del volumen, porque guarda el antes y el después de cada cambio. Es la única que justificaría, a futuro, archivar los años cerrados.

### Conclusión

Incluso en el escenario de expansión, la base no supera los 0,5 GB en cinco años, un volumen pequeño para PostgreSQL. Cualquier servidor universitario con 2 GB de RAM y 10 GB libres en disco es suficiente; el respaldo diario completo ocupa pocos megabytes y tarda segundos. No se necesita particionado, réplicas ni almacenamiento externo.

## Estrategias de respaldo y seguridad

### Política de respaldo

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

### Recuperación

- **Error de un usuario** (por ejemplo, una venta mal registrada): se anula con motivo o se reactiva el registro; no se restaura la base.
- **Consulta de un valor anterior:** la bitácora conserva el antes y el después de cada cambio.
- **Pérdida de la base o del servidor:** se instala PostgreSQL, se ejecuta `npm run db:migrate` para crear el esquema y se restaura la última copia con `npm run db:restore`.
- **Prueba periódica:** una vez al mes se restaura la última copia en una base aparte para confirmar que sirve.

### Protección de datos

| Amenaza | Medida implementada |
|----------------------------|--------------------------------------------------------|
| Robo de contraseñas | Se guardan cifradas con **bcrypt**; nunca en texto plano. |
| Acceso sin autorización | Sesión con token **JWT** que expira; cada petición se valida por rol y por granja (cadena de *guards*). |
| Ver datos de otra granja | Toda consulta se filtra por la granja activa y se verifica que el usuario tenga acceso a ella. |
| Inyección SQL | Todas las consultas usan parámetros (`$1`, `$2`…), nunca texto concatenado. |
| Fuerza bruta | Límite de 100 peticiones cada 15 minutos y 10 intentos de inicio de sesión. |
| Ataques web comunes | Cabeceras de seguridad (Helmet) y CORS restringido al frontend. |
| Exposición de credenciales | Contraseña de la base y clave JWT en variables de entorno, fuera del código. |

### Trazabilidad

La tabla `audit_log` registra cada inicio y cierre de sesión, cada creación, edición, anulación y desactivación, y los intentos de un usuario de darse más permisos de los que tiene. La aplicación no ofrece ninguna operación para editar o borrar la bitácora, de modo que siempre puede responderse quién cambió un dato, cuándo y qué valor tenía antes.

# Diseño de interfaz gráfica de usuario

<!--
Entrega 3 (Unidad III). Fuente de la sección 5 del documento final: tools/build.mjs la integra tal cual.
Las capturas van en entrega_03/capturas/ y se citan como imagen Markdown con la ruta
entrega_03/capturas/<archivo>.png; el script las numera junto con los diagramas.
-->

La interfaz es una aplicación web (Next.js 15 y React 18) que se usa en la oficina de la unidad y junto a las pozas, desde una computadora, una tableta o un teléfono. Sus usuarios son personal técnico y administrativo de la Facultad de Zootecnia, que conoce bien el manejo de cuyes pero no necesariamente la informática. Por eso las decisiones de diseño persiguen tres objetivos: usar el vocabulario de la granja, evitar que se registre un dato imposible y que cada pantalla se entienda sin capacitación.

## Principios de usabilidad aplicados

### Leyes de la Gestalt

| Ley | Aplicación en Cuy-System | Efecto buscado |
|------------------|--------------------------------------|--------------------------------------------------------|
| **Proximidad** | Cada etiqueta va pegada encima de su campo (`Campo`), y los campos de un mismo dato se agrupan en una fila (por ejemplo, vivos machos, vivos hembras y muertos en el parto). Los filtros de una lista van juntos en una sola barra (`BarraFiltros`). | Se lee qué etiqueta corresponde a qué campo y qué controles actúan sobre la misma lista. |
| **Semejanza** | Las tarjetas de los hubs comparten forma, y su color de acento indica la categoría: reproducción en granate, sanidad en rojo, manejo en verde. Todos los botones principales son granates y los secundarios, contorneados. | El usuario reconoce una acción del mismo tipo en cualquier pantalla. |
| **Región común** | Indicadores del panel en tarjetas con borde y fondo propios; formularios dentro de una tarjeta; diálogos en una caja sobre un fondo oscurecido. | Separa bloques de información sin necesidad de líneas o títulos adicionales. |
| **Figura y fondo** | Los diálogos oscurecen y bloquean la página de atrás (`Dialogo`), y el foco queda dentro de la caja. | Queda claro que hay que terminar o cancelar la tarea antes de seguir. |
| **Continuidad** | El panel muestra el ciclo biológico como una fila de pasos numerados unidos por flechas (empadre, gestación, parto, destete, recría y venta); el asistente de empadre avanza en tres pasos numerados (selección, confirmación y resultado). | El usuario sigue el orden real del proceso productivo. |
| **Cierre y simplicidad (Prägnanz)** | Tema de dos colores (crema y granate), íconos de línea simples y un solo tipo de tarjeta para todo el sistema. | Pocas formas distintas, fáciles de reconocer. |

![Figura 29. Hub de Eventos: tarjetas con la misma forma, color de acento por categoría y filtro por categoría (semejanza y proximidad)](entrega_03/capturas/hub-eventos.png){ width=6.2in }

![Figura 30. Panel: indicadores en tarjetas (región común), ciclo biológico en pasos continuos y ocupación de jaulas con color según el estado](entrega_03/capturas/panel.png){ width=6.2in }

![Figura 31. Registro de partos: cada etiqueta sobre su campo y los pesos de las crías agrupados por sexo (proximidad)](entrega_03/capturas/partos.png){ width=6.2in }

### Heurísticas de Nielsen

| Heurística | Aplicación en Cuy-System |
|------------------|--------------------------------------------------------|
| 1. Visibilidad del estado del sistema | Mensajes de carga y bloques animados mientras llegan los datos; el número de resultados de cada lista se actualiza al filtrar y se anuncia al lector de pantalla (`aria-live`); el menú marca la sección actual (`aria-current`); el asistente de empadre indica el paso en curso; el panel muestra alertas de destete, partos próximos y jaulas llenas. |
| 2. Coincidencia con el mundo real | Términos de la unidad: empadre, poza y jaula, gazapo, recría, destete, descarte; códigos UM y UH como en los registros en papel; los reportes Excel conservan el formato de las plantillas oficiales. |
| 3. Control y libertad del usuario | Todo diálogo se cierra con Esc o con Cancelar; «Limpiar filtros» vuelve la lista a su estado inicial; «Volver a…» regresa al hub de la sección; una venta o mortalidad registrada por error se anula desde la auditoría, con motivo, y los animales vuelven a estar activos. |
| 4. Consistencia y estándares | Un solo componente por tipo de elemento: `Campo` para cada campo, `BarraFiltros` para los filtros, `Dialogo` y `Confirmaciones` para todas las ventanas (se eliminaron las ventanas nativas del navegador); los estilos salen de un único tema (`lib/ui.ts`). |
| 5. Prevención de errores | No se aceptan fechas futuras; los selectores solo ofrecen animales activos del sexo y la categoría que corresponden; antes de exceder la capacidad de una jaula o empadrar un animal sin fecha de nacimiento se pide confirmación explícita; el formulario muestra el código que recibirá el animal antes de guardarlo. |
| 6. Reconocer antes que recordar | Selector de animales con búsqueda por código; tarjetas de cada hub con descripción y buscador por palabras clave; búsqueda global de animales, ventas y eventos; el código asignado se muestra en lugar de pedir que se recuerde la numeración. |
| 7. Flexibilidad y eficiencia de uso | Registro por lote (pesajes, ventas y mortalidad de varios animales a la vez); los filtros de cada lista se recuerdan durante la sesión; Enter envía el diálogo; los borradores de formularios largos se conservan si se cambia de pantalla. |
| 8. Diseño estético y minimalista | Cada pantalla muestra solo lo necesario para su tarea; las opciones de administración no aparecen para quien no puede usarlas; la jerarquía se marca con tamaño y peso de letra, no con colores adicionales. |
| 9. Ayudar a reconocer, diagnosticar y recuperarse de errores | Los errores se muestran sobre el formulario, en lenguaje de la granja y diciendo qué hacer («Indica cuántas crías nacieron, vivas o muertas», «La fecha de empadre no puede ser anterior al último parto de la hembra»); el backend indica además el campo que falló, y las pantallas de ventas, mortalidad, destetes y conteos lo usan para dar un mensaje preciso; si se pierde la conexión, el mensaje lo dice en lugar de un código técnico. |
| 10. Ayuda y documentación | Notas de ayuda debajo de los campos que lo requieren; la vista *Flujo de procesos* explica el ciclo productivo; los plazos (destete a 15 días, gestación de 67 días) se explican junto a las alertas; el manual de instalación está en el README del repositorio. |

![Figura 32. Mensaje de error en lenguaje del usuario, que indica qué corregir (heurística 9)](entrega_03/capturas/error-parto.png){ width=6.2in }

![Figura 33. Confirmación antes de una acción destructiva: el fondo se oscurece, el botón peligroso va en rojo y Cancelar tiene el foco (heurísticas 3 y 5; figura y fondo)](entrega_03/capturas/confirmacion.png){ width=6.2in }

![Figura 34. Lista de animales con un filtro activo: «Limpiar filtros (1)» y el número de resultados (heurísticas 1 y 3)](entrega_03/capturas/filtros-activos.png){ width=6.2in }

## Diagrama de navegación

Al iniciar sesión, el sistema dirige a cada usuario según su rol. Quien tiene acceso a varias granjas elige primero con cuál trabajar; luego llega al panel. El menú lateral lleva a las secciones, y cada sección (hub) agrupa sus pantallas en tarjetas. El control de acceso se aplica en dos lugares: el frontend oculta y bloquea las rutas no permitidas (`RoleGate`) y el backend rechaza con 403 cualquier petición fuera del rol.

![Figura 35. Diagrama de navegación entre pantallas](img/7e5953d041b3.png){ width=6.2in }

El menú, las tarjetas de los hubs y los pasos de *Flujo de procesos* muestran solo las pantallas que el rol puede abrir; si alguien escribe una ruta no permitida, vuelve a su pantalla de inicio. Dentro de cada pantalla, los formularios y los botones de registrar, editar, anular y exportar solo aparecen con el permiso correspondiente; sin él, la pantalla queda en modo consulta con un aviso. Las decisiones vienen de una sola tabla de permisos (`permisos.ts`), igual en el frontend y en el backend (sección 6).

| Rol | Pantalla de inicio | Qué ve | Qué registra |
|------------|------------------|----------------------------------|----------------------------------|
| Superadmin | Usuarios y cuentas | Usuarios y Granjas. No entra a la operación de las granjas. | Cuentas, granjas y su asignación. |
| Admin | Panel de la granja elegida | Todas las secciones, incluidas Usuarios y Auditoría. | Todo lo operativo, estructura, catálogos, configuración y anulaciones. |
| Encargado | Panel de la granja elegida | Todas las secciones operativas; Estructura y Catálogos en consulta. | Animales, reproducción, pesajes, sanidad, traslados, mortalidad, ventas y conteos. |
| Supervisor | Panel de la granja elegida | Lo mismo que el encargado, en consulta, más el consolidado institucional. | Transferencias entre granjas. |
| Auxiliar | Panel de la granja elegida | Lo mismo que el encargado, sin Ventas. | Pesajes, tratamientos y traslados entre jaulas. |

## Prototipos de alta resolución

### Bocetos de baja resolución

Antes de construir las pantallas se dibujaron bocetos en escala de grises de los cuatro tipos de pantalla que se repiten en el sistema: el panel, el hub de una sección, un formulario de registro y una lista con filtros. Los bocetos fijan qué va en cada zona y en qué orden se lee, sin decidir todavía colores ni tipografía. Todas las demás pantallas siguen una de estas cuatro plantillas.

![Figura 36. Boceto del panel: indicadores, ciclo productivo y mapa de jaulas](entrega_03/capturas/boceto-panel.png){ width=6.2in }

![Figura 37. Boceto del hub de una sección: buscador, categorías, aviso y tarjetas](entrega_03/capturas/boceto-hub.png){ width=6.2in }

![Figura 38. Boceto del formulario de parto: zona de mensajes, campos con etiqueta, pesos por sexo y lista debajo](entrega_03/capturas/boceto-parto.png){ width=6.2in }

![Figura 39. Boceto de una lista con filtros: acciones, barra de filtros con contador y tabla con acciones por fila](entrega_03/capturas/boceto-lista.png){ width=6.2in }

### Prototipo interactivo

El prototipo interactivo está en Figma:

- Archivo de diseño: <https://www.figma.com/design/cMLTMaUL7Gae391lrUI8w2>
- Modo presentación (prototipo navegable): <https://www.figma.com/proto/cMLTMaUL7Gae391lrUI8w2>

El archivo tiene tres páginas. **Guía de estilo y componentes** contiene las variables de color del tema y los componentes reutilizables (botón con sus variantes, campo, ítem de menú, barra lateral y tarjetas), con los mismos nombres y valores que el código. **Bocetos (baja resolución)** contiene los cuatro bocetos anteriores. **Prototipo (alta resolución)** contiene siete pantallas construidas con esos componentes, con texto y capas editables:

| Pantalla | Interacciones |
|------------------|--------------------------------------------------------|
| Inicio de sesión | «Iniciar sesión» lleva al panel. |
| Panel | El menú lleva a Eventos; «Cerrar sesión» vuelve al inicio. |
| Hub de Eventos | La tarjeta «Partos y Camadas» abre el registro de partos. |
| Partos | «Registrar parto» sin crías muestra el error; «Volver a Eventos» regresa al hub. |
| Partos con error | Mismo formulario con el mensaje de error sobre los campos. |
| Panel (teléfono) | El botón de menú abre el cajón lateral. |
| Menú (teléfono) | El botón × y la opción Panel cierran el cajón. |

El prototipo tiene dos flujos de inicio: *Escritorio: del inicio de sesión al registro de un parto* y *Teléfono: panel y menú*. En el menú del teléfono ya se aplica la corrección del hallazgo 3 de la sección 5.5: el botón para cerrar tiene su propio espacio y no se superpone al nombre del sistema.

Las capturas siguientes son de la aplicación construida, con datos de demostración, y muestran que el producto sigue el prototipo. Además de las mostradas en 5.1, estas son las pantallas principales del ciclo productivo:

![Figura 40. Inicio de sesión](entrega_03/capturas/login.png){ width=6.2in }

![Figura 41. Flujo de procesos: las tres fases de la granja con sus indicadores del mes y los pasos que llevan a cada pantalla](entrega_03/capturas/flujo.png){ width=6.2in }

![Figura 42. Asistente de empadre en tres pasos](entrega_03/capturas/empadres.png){ width=6.2in }

![Figura 43. Registro de venta: selección de animales con filtros y comprobante obligatorio](entrega_03/capturas/ventas.png){ width=6.2in }

### Adaptación a dispositivos

La interfaz es adaptable (*responsive*) y no tiene una versión aparte para móviles. Se diseñó para tres anchos:

| Dispositivo | Ancho | Cambios de la interfaz |
|------------------|------------|--------------------------------------------------------|
| Escritorio | 1024 px o más | Menú lateral desplegado con nombres de sección, formularios en varias columnas y tablas completas. |
| Tableta | 768 a 1023 px | Por debajo de 960 px el menú lateral empieza plegado (solo íconos) y se despliega con un botón; los encabezados de las tablas no se parten y la tabla se desplaza en horizontal dentro de su contenedor. |
| Teléfono | Menos de 768 px | El menú lateral se convierte en un cajón que se abre desde una barra superior; los campos ocupan todo el ancho y usan letra de 16 px (evita el zoom automático de iOS al escribir); las celdas reducen su margen; los botones y tarjetas se apilan. |

Los títulos usan tamaños fluidos (`clamp()`) que crecen con el ancho de la pantalla, y las imágenes nunca superan el ancho de su contenedor.

![Figura 44. Panel en tableta (820 px): menú plegado en íconos e indicadores en dos columnas](entrega_03/capturas/panel-tableta.png){ width=5.21in }

![Figura 45. Panel en teléfono (390 px): barra superior con botón de menú y tarjetas apiladas](entrega_03/capturas/panel-telefono.png){ width=3.47in }

![Figura 46. Menú en teléfono: cajón lateral con la sección actual marcada](entrega_03/capturas/menu-telefono.png){ width=3.47in }

## Guía de estilo

La guía de estilo está implementada en código: los colores, tipografías y estilos comunes salen de `frontend/src/lib/ui.ts` y `app/globals.css`, y los componentes reutilizables viven en `frontend/src/components/`. Así, la guía no puede desviarse de lo que el usuario ve.

### Colores

La paleta toma los colores institucionales de la Facultad de Zootecnia: un granate como color de marca y una base crema que cansa menos la vista que el blanco puro en jornadas largas.

| Uso | Nombre en el tema | Color | Dónde se usa |
|------------------|----------------|-----------|--------------------------------------------------------|
| Marca | `maroon` | `#7A1216` | Botones principales, enlaces, foco y elementos activos. |
| Marca oscuro | `maroonDeep` | `#4F0C10` | Títulos, etiquetas de los campos y menú. |
| Marca suave | `maroonSoft` | `#A33A3E` | Estados intermedios y decoración. |
| Fondo | `cream` | `#F4EDE2` | Fondo general de la aplicación. |
| Superficie | `creamSoft` / `white` | `#FFFCFA` / `#FFFFFF` | Tarjetas, tablas y campos. |
| Texto | `ink` | `#2C181A` | Texto principal. |
| Texto secundario | `muted` | `#705A4F` | Descripciones, ayudas y contadores. |
| Borde | `border` | `#E0D3BF` | Separadores de tarjetas y tablas. |
| Borde de campos | `borderInput` | `#96806E` | Contorno de campos, selectores y buscadores. |
| Error | `danger` sobre `errorBg` | `#9B1C1F` / `#FBECEC` | Mensajes de error y acciones destructivas. |
| Correcto | `success` | `#166534` | Confirmaciones y ocupación normal. |
| Advertencia | `warning` | `#9A4A0B` | Plazos próximos y ocupación al límite. |

### Tipografía

| Uso | Fuente | Tamaño | Motivo |
|------------------|----------------|-----------|--------------------------------------------------------|
| Títulos | Fraunces (serif), con Libre Baskerville y Georgia de respaldo | 1,5 a 2 rem, fluido | Tono institucional y académico, distinto del cuerpo. |
| Cuerpo y formularios | Source Sans 3 (sans serif), con Segoe UI de respaldo | 1 rem; 16 px mínimo en teléfonos | Muy legible en pantallas pequeñas y con números tabulares en las tablas. |
| Etiquetas | Source Sans 3, seminegrita | 0,8 rem | Se distinguen del valor del campo sin ocupar espacio. |

Ambas fuentes se cargan con `next/font` desde el propio servidor de la aplicación, de modo que no dependen de servicios externos al mostrarse.

### Componentes reutilizables

| Componente | Para qué sirve | Reglas de uso |
|------------------|--------------------------------------|--------------------------------------------------------|
| `Campo` | Envolver cualquier control con su etiqueta visible, asterisco si es obligatorio y nota de ayuda. | Todo campo de formulario va dentro de un `Campo`; la etiqueta envuelve al control, así que tocarla lo enfoca. |
| `BarraFiltros` y `FiltroFechas` | Barra de filtros de una lista con contador de resultados y «Limpiar filtros (n)». | Todas las listas filtran igual; el botón solo aparece si hay filtros activos. |
| `Dialogo` | Base de todas las ventanas: fondo, encabezado con cerrar, cuerpo y pie con botones. | Esc cierra, Tab no sale del diálogo y el foco vuelve al botón que lo abrió. |
| `Confirmaciones` (`confirmar`, `pedirMotivo`) | Preguntar antes de una acción o pedir el motivo de una anulación. | Reemplazan a `window.confirm` y `window.prompt`; las acciones destructivas usan el botón rojo. |
| `FormModal` | Formulario de alta o edición dentro de un diálogo. | Un solo formulario por diálogo; Enter lo envía. |
| `Hub` | Página de sección con tarjetas, filtro por categoría y buscador. | Las tarjetas salen de `lib/rutas.ts`, la única lista de pantallas. |
| `SelectorAnimal` y `SelectorAnimales` | Elegir uno o varios animales por código con búsqueda. | Solo muestran animales activos de la granja y del tipo pedido. |
| `CodigoAsignado` | Mostrar el código que recibirá el animal antes de guardarlo. | Es una vista previa: si otra persona registra antes, el código final es el siguiente. |
| `RoleGate` | Ocultar o bloquear una ruta según el rol. | El backend sigue siendo la autoridad; esto evita mostrar lo que el usuario no puede usar. |

Las figuras de 5.1 muestran estos componentes en uso: `Campo` en el registro de partos, `BarraFiltros` en la lista de animales y `Dialogo` con `Confirmaciones` al eliminar una jaula.

## Consideraciones de accesibilidad

El objetivo es el nivel AA de WCAG 2.1. La tabla resume los criterios que más afectan a esta aplicación y cómo se cumplen; las evidencias de contraste se calcularon con la fórmula de luminancia relativa de WCAG sobre los colores del tema.

| Criterio WCAG 2.1 | Nivel | Cómo se cumple | Evidencia |
|------------------|--------|--------------------------------------|--------------------------------------------------------|
| 1.1.1 Contenido no textual | A | Los íconos decorativos llevan `aria-hidden`; los botones que solo tienen ícono llevan `aria-label`. | 43 `aria-label` y 17 `aria-hidden` en el frontend. |
| 1.3.1 Información y relaciones | A | Etiquetas `<label>` asociadas a cada control (`Campo`), tablas con encabezados `<th>`, regiones con rol (`role="search"` en los filtros, `role="dialog"` o `"alertdialog"` en las ventanas). | Revisión del código de los componentes. |
| 1.4.3 Contraste mínimo (texto) | AA | Todo color de texto del tema supera 4,5:1 sobre todos los fondos: texto principal 14,4:1 a 16,8:1; texto secundario 4,7:1 a 6,4:1; texto blanco en botones granates 10,9:1. | Tabla de contrastes y prueba automática `test/hallazgos-gui.test.mjs`. |
| 1.4.4 Cambio de tamaño del texto | AA | Tamaños en `rem` y títulos fluidos; la página se puede ampliar al 200 % sin perder contenido. | Prueba con el zoom del navegador. |
| 1.4.10 Reajuste del contenido | AA | Diseño adaptable hasta 320 px de ancho sin desplazamiento horizontal de la página (solo las tablas se desplazan dentro de su contenedor). | Capturas de la sección anterior. |
| 1.4.11 Contraste de elementos no textuales | AA | El borde de los campos tiene 3,7:1 sobre blanco y 3,2:1 sobre crema; el indicador de foco, 3,2:1. | Tabla de contrastes y prueba automática. |
| 2.1.1 Teclado | A | Todo se opera con teclado: menú, tarjetas, formularios y diálogos. | Recorrido con Tab, Enter y Esc. |
| 2.1.2 Sin trampas para el foco | A | El diálogo retiene el foco mientras está abierto, pero Esc lo cierra y el foco vuelve al botón que lo abrió. | `Dialogo.tsx`. |
| 2.3.3 Animación por interacciones | AAA (adoptado) | Con «reducir movimiento» activado en el sistema operativo, las animaciones y transiciones se anulan. | Regla `prefers-reduced-motion` en `globals.css`. |
| 2.4.3 Orden del foco | A | El orden del foco sigue el orden visual; al abrir un diálogo, el foco va a su primer campo. | Recorrido con Tab. |
| 2.4.7 Foco visible | AA | Contorno granate de 2 px en todo elemento enfocado con teclado (`:focus-visible`), y anillo y borde granate en los campos. | `globals.css`, `lib/ui.ts` y figura siguiente. |
| 3.1.1 Idioma de la página | A | `<html lang="es">`. | `app/layout.tsx`. |
| 3.3.1 Identificación de errores | A | El error se describe con texto sobre el formulario; el campo que rechazó el servidor se marca con `aria-invalid`, borde rojo y recibe el foco. | `lib/campoConError.ts` y figura de la corrección. |
| 3.3.2 Etiquetas o instrucciones | A | Todo campo tiene etiqueta visible; los obligatorios llevan asterisco y las ayudas van debajo. | Componente `Campo` (#60). |
| 3.3.4 Prevención de errores (legales, financieros, datos) | AA | Las ventas piden comprobante y no admiten uno repetido; las bajas y las anulaciones piden confirmación y motivo, y se pueden revertir. | CU-03 y auditoría. |
| 4.1.2 Nombre, función y valor | A | Controles nativos de HTML; los diálogos declaran `role`, `aria-modal` y su título. | `Dialogo.tsx`. |
| 4.1.3 Mensajes de estado | AA | El contador de resultados y los avisos usan `aria-live` o `role="alert"`, de modo que el lector de pantalla los anuncia sin mover el foco. | `BarraFiltros.tsx` y vistas. |

![Figura 47. Foco visible al recorrer con Tab: la tarjeta enfocada muestra un contorno granate (WCAG 2.4.7)](entrega_03/capturas/foco-teclado.png){ width=6.2in }

### Contraste de la paleta

| Texto | Fondo | Contraste | Resultado (AA: 4,5:1 texto, 3:1 bordes) |
|------------------|------------------|-----------|--------------------------------------------------------|
| `ink` | blanco / crema | 16,8:1 / 14,4:1 | Cumple |
| `muted` | blanco / crema / crema oscuro | 6,4:1 / 5,5:1 / 4,7:1 | Cumple |
| `maroonDeep` | crema | 13,0:1 | Cumple |
| blanco | `maroon` (botón) | 10,9:1 | Cumple |
| `danger` | `errorBg` | 7,1:1 | Cumple |
| `success` | blanco / `okBg` | 7,1:1 / 5,8:1 | Cumple |
| `warning` | blanco / crema | 6,3:1 / 5,4:1 | Cumple |
| `borderInput` (borde de campo) | blanco / crema | 3,7:1 / 3,2:1 | Cumple |

### Hallazgos de la auditoría

La revisión del código y de las capturas encontró siete problemas. Los siete se corrigieron en la rama `fix/hallazgos-gui-68` de la issue #68, y la prueba `frontend/test/hallazgos-gui.test.mjs` impide que vuelvan a aparecer.

| # | Hallazgo | Criterio | Corrección aplicada |
|---|------------------------------------------|----------------|--------------------------------------------|
| 1 | El borde de los campos (`#E0D3BF` sobre blanco) tiene un contraste de 1,47:1, y el criterio pide 3:1 para el borde de un control. | WCAG 1.4.11 | Nuevo color `borderInput` (`#96806E`) en campos, selectores y buscadores. |
| 2 | Tres combinaciones de color quedan por debajo de 4,5:1 (verde sobre `okBg`, ámbar sobre crema y gris sobre crema oscuro). | WCAG 1.4.3 | Se oscurecieron `muted`, `success` y `warning` hasta superar 4,5:1 en todos los fondos. |
| 3 | En el teléfono, el botón para cerrar el menú se superpone al nombre del sistema. | Heurística 8 | El nombre ocupa el espacio libre y se parte en dos líneas en el teléfono. |
| 4 | El registro de animales no deja confirmar el ingreso a una jaula llena: el backend pide confirmación, pero la pantalla solo muestra el error (Traslados y Destetes sí lo permiten). | Heurísticas 3 y 5 | Se pide la confirmación con `confirmar()` y se reenvía con `confirmar_capacidad`; si se cancela, se marca la jaula. |
| 5 | Los errores del servidor se muestran sobre el formulario, pero no marcan el campo que falló (`aria-invalid`) ni le llevan el foco. | WCAG 3.3.1 (mejora) | `lib/campoConError.ts` marca con `aria-invalid` y enfoca el campo en partos, animales y ventas. |
| 6 | Algunas tablas (por ejemplo, la de partos) muestran la fecha como aaaa-mm-dd. | Heurística 4 y localización | `fechaCorta()` en las 20 fechas mostradas de 12 pantallas. |
| 7 | El panel formatea los números con `toLocaleString()` sin indicar la configuración regional, y la moneda aparece como «S/» y como «S/.». | Localización | `lib/formato.ts` (`numero()` y `soles()`) con es-PE en todo el sistema. |

![Figura 48. Corrección 4: la jaula llena pide confirmación antes de registrar el animal](entrega_03/capturas/verif-animales-jaula-llena.png){ width=6.2in }

![Figura 49. Corrección 5: el campo que rechazó el servidor queda marcado y con el foco; las fechas de la tabla ya están en dd/mm/aaaa](entrega_03/capturas/verif-partos-campo.png){ width=6.2in }

![Figura 50. Corrección 3: en el teléfono el nombre del sistema ya no queda bajo el botón de cerrar](entrega_03/capturas/verif-menu-telefono.png){ width=3.47in }


## Localización e internacionalización

Cuy-System está localizado para el español del Perú (`es-PE`), el idioma de todos sus usuarios: el personal de una unidad productiva de la UNAS en Tingo María. Se decidió no traducir la interfaz a otros idiomas en esta versión, por tres motivos:

- **Usuarios:** todo el personal de la unidad y de la facultad trabaja en español; una segunda lengua no tendría usuarios.
- **Vocabulario:** términos como empadre, poza, gazapo o recría son propios de la crianza de cuyes en el Perú y no tienen una traducción establecida que el personal reconozca.
- **Documentos oficiales:** los reportes Excel reproducen plantillas de la unidad que están en español.

Lo que sí se localiza son los formatos:

| Elemento | Formato | Ejemplo | Implementación |
|------------------|----------------|----------------|--------------------------------------------------------|
| Fecha mostrada | dd/mm/aaaa | 17/12/2026 | `fechaCorta()` en `lib/fechas.ts` |
| Fecha guardada y enviada a la API | aaaa-mm-dd (ISO 8601) | 2026-12-17 | `<input type="date">` y `hoyLocal()` |
| Mes y año | nombre del mes en español | diciembre de 2026 | `Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' })` |
| Zona horaria | America/Lima (UTC−5) | — | El día se calcula en la hora local, no en UTC: después de las 19:00 la fecha en UTC ya es la de mañana. |
| Moneda | soles | S/ 25.00 | `soles()` en `lib/formato.ts` (`Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })`) |
| Números | coma para miles y punto decimal, como se usa en el Perú | 1,250.5 | `numero()` en `lib/formato.ts` |
| Peso | gramos, sin decimales | 1250 g | Rango validado por especie en el backend. |

La aplicación queda preparada para incorporar otro idioma: los textos viven en los componentes y en `lib/rutas.ts`, el idioma está declarado en `<html lang="es">` y los formatos usan `Intl`, que acepta cualquier configuración regional. Agregarlo requeriría extraer los textos a archivos de mensajes (por ejemplo, con `next-intl`) y traducir los reportes.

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

![Figura 51. Superadmin: el menú se limita a Usuarios y Granjas](entrega_03/capturas/navegador-superadmin-usuarios.png){ width=6.2in }

![Figura 52. Admin: panel de la granja con sus módulos](entrega_03/capturas/navegador-admin-dashboard.png){ width=6.2in }

![Figura 53. Encargado: panel operativo, sin Usuarios ni Auditoría](entrega_03/capturas/navegador-encargado-dashboard.png){ width=6.2in }

![Figura 54. Admin que abre Granjas: redirigido a su panel](entrega_03/capturas/navegador-admin-redirige-granjas.png){ width=6.2in }

![Figura 55. Superadmin que abre el panel: redirigido a Usuarios](entrega_03/capturas/navegador-superadmin-redirige-dashboard.png){ width=6.2in }

![Figura 56. Resultado de la suite del backend: 153 de 153 pruebas](entrega_04/capturas/evidencia-pruebas-backend-resumen-total.png){ width=6.2in }

![Figura 57. Resultado de la suite del frontend: 35 de 35 pruebas](entrega_04/capturas/evidencia-pruebas-frontend-resumen-total.png){ width=6.2in }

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

# Conclusiones y trabajo futuro

## Conclusiones

1. **El diseño resolvió el problema de la unidad.** Los procesos que la Facultad de Zootecnia llevaba en fichas y hojas de cálculo (empadres, partos, destetes, ventas, mortalidad e inventario) quedaron en un sistema que calcula los plazos, impide los datos imposibles y genera los reportes con las plantillas oficiales. Con las cifras de la unidad, el resumen de inventario cuadra (cierre 2025: 244 + 929 − 327 − 352 = 494), y una prueba automática lo verifica.

2. **El monolito modular con Clean Architecture fue la elección adecuada.** Las operaciones críticas tocan varias tablas a la vez (un parto crea crías, pesos, mortalidad y auditoría) y se resolvieron con transacciones locales, sin la complejidad de un sistema distribuido. La separación en capas se cumple en el código: la aplicación no conoce Prisma y el dominio no conoce NestJS, de modo que cambiar el acceso a datos de SQL a Prisma solo tocó la infraestructura.

3. **Normalizar el modelo de datos mejoró la calidad del sistema, no solo del diagrama.** Llevar el esquema a 3FN eliminó datos que podían contradecirse (como las preñadas escritas a mano en el empadre) y obligó a guardar cada salida de animal en su tabla de detalle. Eso permitió anular ventas y mortalidades devolviendo cada animal a su estado anterior.

4. **La interfaz se diseñó para el personal de la granja, y la auditoría la mejoró.** El vocabulario de la unidad, los componentes únicos y las confirmaciones explícitas responden a las heurísticas de Nielsen. Revisar la interfaz contra WCAG 2.1 encontró siete problemas reales, entre ellos un error que impedía registrar un animal en una jaula llena. Se corrigieron y quedaron protegidos por pruebas.

5. **Las tres perspectivas son coherentes porque comparten el vocabulario y los contratos.** El mismo nombre identifica un concepto en el glosario, la tabla, el servicio y la pantalla; el backend devuelve el campo que falló y la interfaz lo señala; el tema visual del código es el mismo del prototipo en Figma.

6. **Las pruebas automatizadas sostienen el diseño.** Las 197 pruebas (161 del backend y 36 del frontend) se ejecutan en cada cambio junto con la verificación de tipos y el despliegue con Docker, y cada error corregido agregó la prueba que lo reproduce.

## Limitaciones

- La evaluación de desempeño se hizo con datos de demostración, no con el volumen de un año de producción.
- La interfaz no se evaluó todavía con usuarios reales de la unidad.
- El caso de uso de sanidad (CU-05) no tiene pruebas automatizadas.

## Trabajo futuro

| Mejora | Motivo | Sección relacionada |
|------------------|--------------------------------------------|----------------|
| Pantalla de auditoría para el superadmin. | Hoy los registros sin granja (inicios de sesión, cambios de granjas) solo se consultan en la base de datos. | 5.2, 6.1 |
| Tipar los puertos de repositorio con los contratos del Anexo A. | Hoy aceptan `any`, y el compilador no verifica el contrato. | 3.1, 3.6 |
| Mover reglas del empadre, la venta y la jaula a entidades del dominio. | Dar a cada entidad la responsabilidad de su propia validez (experto en información). | 3.6 |
| Escribir la auditoría dentro de la transacción de la operación. | Que nunca quede una operación sin su registro. | 3.5 |
| Pruebas unitarias de todos los casos de uso con puertos falsos, empezando por sanidad. | Pruebas más rápidas y sin base de datos. | 6.2 |
| Medir el desempeño con el volumen estimado de un año y con varios usuarios a la vez. | Confirmar la estimación de la sección 4.5. | 4.5, 6.2 |
| Pruebas de usabilidad con el personal de la unidad. | Validar las decisiones de la sección 5 con sus usuarios reales. | 5.1 |
| Registro sin conexión, con sincronización posterior. | Hoy, ante un corte de conexión, solo se conserva el borrador del formulario (RNF-16). | 5.3 |
| Un segundo módulo de especie (por ejemplo, conejos). | Validar en la práctica la extensión por módulo sin modificar `platform`. | 3.1, 3.8 |
| Dividir los componentes más grandes (`Layout.tsx`, `Dashboard.tsx`). | Facilitar su mantenimiento y sus pruebas. | 6.2 |

# Referencias bibliográficas

::: {custom-style="Bibliography"}
Bass, L., Clements, P., & Kazman, R. (2021). *Software architecture in practice* (4th ed.). Addison-Wesley.

Elmasri, R., & Navathe, S. B. (2016). *Fundamentals of database systems* (7th ed.). Pearson.

Evans, E. (2003). *Domain-driven design: Tackling complexity in the heart of software*. Addison-Wesley.

Fowler, M. (2002). *Patterns of enterprise application architecture*. Addison-Wesley.

Gamma, E., Helm, R., Johnson, R., & Vlissides, J. (1994). *Design patterns: Elements of reusable object-oriented software*. Addison-Wesley.

International Organization for Standardization. (2023). *ISO/IEC 25010:2023. Systems and software engineering — Systems and software Quality Requirements and Evaluation (SQuaRE) — Product quality model*. ISO.

Larman, C. (2005). *Applying UML and patterns: An introduction to object-oriented analysis and design and iterative development* (3rd ed.). Prentice Hall.

Martin, R. C. (2008). *Clean code: A handbook of agile software craftsmanship*. Prentice Hall.

Martin, R. C. (2018). *Clean architecture: A craftsman's guide to software structure and design*. Prentice Hall.

Nielsen, J. (2024, 30 de enero). *10 usability heuristics for user interface design*. Nielsen Norman Group. https://www.nngroup.com/articles/ten-usability-heuristics/

Object Management Group. (2014). *Business Process Model and Notation (BPMN), version 2.0.2*. OMG.

Pressman, R. S., & Maxim, B. R. (2021). *Ingeniería del software: Un enfoque práctico* (9.ª ed.). McGraw-Hill.

Sommerville, I. (2018). *Ingeniería del software* (10.ª ed.). Pearson.

Wagemans, J., Elder, J. H., Kubovy, M., Palmer, S. E., Peterson, M. A., Singh, M., & von der Heydt, R. (2012). A century of Gestalt psychology in visual perception: I. Perceptual grouping and figure–ground organization. *Psychological Bulletin, 138*(6), 1172–1217. https://doi.org/10.1037/a0029333

World Wide Web Consortium. (2018). *Web Content Accessibility Guidelines (WCAG) 2.1*. W3C. https://www.w3.org/TR/WCAG21/
:::

# Anexos {.unnumbered}

## Anexo A. Especificación de la API REST {.unnumbered}

Las tablas de este anexo se generan desde la especificación OpenAPI que publica el propio backend (`node tools/anexo-api.mjs`), por lo que coinciden con las rutas implementadas.

### Convenciones {.unnumbered}

| Aspecto | Valor |
|----------------|------------------------------------------|
| URL base | `http://<servidor>:3001/api/v1` |
| Formato | JSON (los reportes devuelven `.xlsx`) |
| Autenticación | `Authorization: Bearer <token JWT>` (todas las rutas salvo el inicio de sesión) |
| Granja activa | Cabecera `x-farm-id` (obligatoria en rutas de granja) |
| Especie | Cabecera `x-species-id` (obligatoria en rutas de granja) |
| Respuesta correcta | 200 o 201 con los datos |
| Respuesta con error | 400, 401, 403, 404 o 409 con `{ "error": "mensaje", "campo": "…" }`; `campo` indica qué dato corregir |
| Confirmaciones | Un 409 con `requiere_confirmacion` pide confirmar una situación de riesgo (por ejemplo, sobrecupo); se reenvía con `confirmar_*: true` |
| Documentación interactiva | Swagger en `/api-docs` (solo en desarrollo) |

<!-- api:inicio -->

### Módulo Platform {.unnumbered}

**Autenticación**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| POST | `/auth/login` | body: `email`\*, `password`\* | Iniciar sesión (devuelve token JWT, usuario y granjas) |
| POST | `/auth/logout` | — | Cerrar sesión |
| GET | `/auth/me` | — | Usuario autenticado y sus granjas |

**Usuarios**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/users` | — | Listar usuarios visibles para el rol actual |
| POST | `/users` | body: `nombre`\*, `email`\*, `password`\*, `rol`\*, `especie_ids`, `granja_ids` | Crear usuario |
| PATCH | `/users/:id` | ruta: `id`; body: `nombre`, `password`, `activo`, `granja_ids` | Editar usuario |

**Granjas**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/farms` | — | Granjas accesibles para el usuario |
| POST | `/farms` | body: `nombre`\*, `id_especie`\*, `ubicacion` | Crear granja |
| PATCH | `/farms/:id` | ruta: `id`; body: `nombre`\*, `ubicacion` | Editar granja |
| PATCH | `/farms/:id/deactivate` | ruta: `id` | Eliminar granja (borrado lógico: queda inactiva) |
| PUT | `/farms/:id/users` | ruta: `id`; body: `usuario_ids`\* | Reemplazar los usuarios asignados a la granja |

**Especies**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/species` | — | Especies (módulos) disponibles para el usuario |

**Áreas**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/areas` | — | Listar áreas de la granja |
| POST | `/areas` | body: `nombre`\*, `proposito`, `ids_recintos` | Crear área |
| PATCH | `/areas/:id` | ruta: `id`; body: `nombre`\*, `proposito`, `ids_recintos` | Editar área |
| PATCH | `/areas/:id/deactivate` | ruta: `id` | Eliminar área (borrado lógico; sus jaulas quedan sin área) |
| GET | `/areas/summary` | — | Resumen de ocupación por área |

**Recintos (jaulas)**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/recintos` | — | Listar jaulas de la granja |
| POST | `/recintos` | body: `codigo`\*, `id_area`, `capacidad_maxima` | Crear jaula |
| PATCH | `/recintos/:id` | ruta: `id`; body: `codigo`, `id_area`, `capacidad_maxima` | Editar jaula |
| GET | `/recintos/:id/animals` | ruta: `id` | Animales en una jaula |
| PATCH | `/recintos/:id/deactivate` | ruta: `id` | Eliminar jaula (borrado lógico; debe estar vacía) |
| GET | `/recintos/occupancy` | — | Ocupación de jaulas |

**Animales**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/animals` | — | Listar animales (filtros por query string) |
| POST | `/animals` | body: `codigo`\*, `sexo`\*, `id_recinto`\*, `id_raza`, `id_categoria`, `fecha_nacimiento`, `particularidad`, `confirmar_capacidad`, `confirmar_reuso` | Registrar animal |
| PATCH | `/animals/:id` | ruta: `id`; body: `estado`, `motivo_baja`, `fecha_baja`, `id_categoria`, `id_recinto`, `particularidad` | Editar o dar de baja un animal |
| GET | `/animals/next-code` | query: `sexo` | Código que recibirá el próximo animal (UM machos, UH hembras) |
| GET | `/animals/search/:codigo` | ruta: `codigo` | Buscar animal por código |

**Pesajes**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| POST | `/weighings` | body: `id_animal`\*, `fecha`\*, `peso_gramos`\*, `confirmar_fuera_rango` | Registrar pesaje individual |
| GET | `/weighings/animal/:id_animal` | ruta: `id_animal` | Evolución de peso de un animal |
| GET | `/weighings/average` | — | Peso promedio |
| POST | `/weighings/batch` | body: `fecha`\*, `pesajes`\*, `confirmar_fuera_rango` | Registrar pesajes por lote |
| GET | `/weighings/ranges` | — | Rangos de peso esperados por categoría |
| PUT | `/weighings/ranges` | — | Actualizar rangos de peso |

**Tratamientos**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/treatments` | — | Historial de tratamientos |
| POST | `/treatments` | body: `tipo`, `producto`\*, `dosis`, `via`, `fecha_inicio`\*, `duracion_dias`\*, `diagnostico`, `responsable`, `id_animal`, `ids_animales`, `id_recinto`, `id_area` | Registrar tratamiento |
| PATCH | `/treatments/:id/complete` | ruta: `id`; body: `motivo_cierre` | Finalizar tratamiento |
| GET | `/treatments/in-progress` | — | Tratamientos en curso |

**Mortalidad**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/mortality` | — | Listar registros de mortalidad |
| POST | `/mortality` | body: `fecha`\*, `id_animales`\*, `causa`, `id_recinto` | Registrar mortalidad de uno o varios animales |

**Auditoría**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/audit` | — | Bitácora de auditoría de la granja |
| POST | `/audit/void/mortality/:id` | ruta: `id`; body: `motivo`\* | Anular un registro de mortalidad |
| POST | `/audit/void/sale/:id` | ruta: `id`; body: `motivo`\* | Anular una venta |

### Módulo Cuyes {.unnumbered}

**Catálogos**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/catalogs/breeds` | — | Listar razas |
| POST | `/cuyes/catalogs/breeds` | body: `nombre`\* | Crear raza |
| PATCH | `/cuyes/catalogs/breeds/:id/deactivate` | ruta: `id` | Desactivar raza |
| GET | `/cuyes/catalogs/categories` | — | Listar categorías |
| POST | `/cuyes/catalogs/categories` | body: `nombre`\*, `proposito_area` | Crear categoría |
| PATCH | `/cuyes/catalogs/categories/:id/deactivate` | ruta: `id` | Desactivar categoría |
| GET | `/cuyes/catalogs/transitions` | — | Transiciones de categoría permitidas |
| POST | `/cuyes/catalogs/transitions/apply` | body: `ids_animales`\* | Confirmar cambios de categoría por edad |

**Empadres**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/breedings` | — | Listar empadres |
| POST | `/cuyes/breedings` | body: `id_macho`, `hembras`\*, `id_recinto`, `fecha`\*, `peso_antes`, `peso_despues`, `fecha_peso_despues`, `notas` | Crear empadre |
| POST | `/cuyes/breedings/:id/close` | ruta: `id`; body: `id_recinto_retorno`\*, `peso_despues`, `fecha` | Cerrar empadre y devolver el macho a una jaula |
| PATCH | `/cuyes/breedings/:id/females/:femaleId` | ruta: `id`, `femaleId`; body: `resultado`\*, `fecha`\* | Registrar resultado de una hembra en el empadre |
| POST | `/cuyes/breedings/breeding-females` | body: `codigo`\*, `id_recinto`\*, `id_raza`, `id_categoria`, `fecha_nacimiento`, `particularidad` | Registrar hembra reproductora |
| GET | `/cuyes/breedings/breeding-females/:id` | ruta: `id` | Perfil reproductivo de una hembra |
| POST | `/cuyes/breedings/breeding-males` | body: `codigo`\*, `id_recinto`\*, `id_raza`, `id_categoria`, `fecha_nacimiento`, `particularidad` | Registrar macho reproductor |
| GET | `/cuyes/breedings/breeding-males/:id` | ruta: `id` | Perfil reproductivo de un macho |
| GET | `/cuyes/breedings/cage/:id/females` | ruta: `id` | Hembras disponibles en una jaula |

**Partos**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/births` | — | Listar partos |
| POST | `/cuyes/births` | body: `id_hembra`\*, `id_empadre`, `fecha`\*, `vivos_m`, `vivos_h`, `muertos`, `pesos_m`, `pesos_h` | Registrar parto |

**Destetes**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/weanings` | — | Listar destetes |
| POST | `/cuyes/weanings` | body: `id_parto`\*, `fecha`\*, `crias`\*, `id_recinto_m`, `id_recinto_h`, `confirmar_capacidad`, `confirmar_area` | Registrar destete de un parto |
| GET | `/cuyes/weanings/births/:id/pups` | ruta: `id` | Crías activas de un parto, para elegir su destino al destete |

**Movimientos**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/movements` | — | Listar movimientos |
| GET | `/cuyes/movements/animal/:id_animal` | ruta: `id_animal` | Historial de movimientos de un animal |
| GET | `/cuyes/movements/cage/:cage_id` | ruta: `cage_id` | Historial de movimientos de una jaula |
| GET | `/cuyes/movements/destination-cages/:farm_id` | ruta: `farm_id` | Jaulas disponibles en otra granja (para traslados) |
| GET | `/cuyes/movements/out-of-area` | — | Animales fuera del área que corresponde a su categoría |
| GET | `/cuyes/movements/overcapacity` | — | Jaulas sobre su capacidad |
| POST | `/cuyes/movements/relocate` | body: `fecha`\*, `id_recinto_destino`\*, `ids_animales`, `id_recinto_origen_completa`, `motivo`, `confirmar_capacidad`, `confirmar_area` | Reubicar animales dentro de la granja |
| POST | `/cuyes/movements/transfer` | body: `fecha`\*, `id_granja_destino`\*, `id_recinto_destino`\*, `ids_animales`\*, `motivo`\*, `confirmar_capacidad` | Trasladar animales a otra granja de la misma especie |

**Ventas**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/sales` | — | Listar ventas |
| POST | `/cuyes/sales` | body: `fecha`\*, `id_animales`\*, `comprador`, `precio`, `tipo_comprobante`\*, `serie`\*, `numero`\*, `observaciones` | Registrar venta de uno o varios animales con un comprobante de la caja UNAS |
| GET | `/cuyes/sales/discards` | — | Animales marcados para descarte (vendibles) |
| POST | `/cuyes/sales/discards` | body: `fecha`\*, `id_animales`\*, `comprador`, `precio`, `tipo_comprobante`\*, `serie`\*, `numero`\* | Vender animales de descarte con un comprobante de la caja UNAS |

**Inventario**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/inventory/by-area` | — | Inventario por área |
| GET | `/cuyes/inventory/by-category-area` | — | Inventario por categoría y área |
| GET | `/cuyes/inventory/consolidated` | — | Inventario consolidado de todas las granjas del usuario |
| GET | `/cuyes/inventory/counts` | — | Conteos físicos de jaulas (filtros: desde, hasta, id_recinto) |
| POST | `/cuyes/inventory/counts` | body: `fecha`\*, `id_recinto`\*, `contados_m`\*, `contados_h`\*, `pesos_muestra`, `observaciones` | Registrar conteo físico de una jaula y conciliarlo con el sistema |
| GET | `/cuyes/inventory/monthly-summary` | — | Resumen mensual de inventario |
| GET | `/cuyes/inventory/population` | — | Población actual |

**Alertas**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/alerts` | — | Alertas activas de la granja |
| GET | `/cuyes/alerts/config` | — | Configuración de plazos de alertas |
| PUT | `/cuyes/alerts/config` | body: `items`\* | Guardar configuración de alertas |
| POST | `/cuyes/alerts/discard` | body: `tipo`\*, `id_animal`, `id_referencia`, `motivo` | Descartar una alerta |

**Ranking**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/ranking` | — | Ranking de reproductores |
| POST | `/cuyes/ranking/:id_animal/mark` | ruta: `id_animal`; body: `accion`\* | Marcar un reproductor para descarte o reemplazo |
| GET | `/cuyes/ranking/config` | — | Ponderación de los criterios del ranking |
| PUT | `/cuyes/ranking/config` | body: `ponderacion_partos`, `ponderacion_camada`, `ponderacion_destete`, `ponderacion_mortalidad`, `ponderacion_peso_nacimiento`, `ponderacion_peso_destete`, `ponderacion_prenez_macho` | Actualizar la ponderación de los criterios del ranking |

**Reportes**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/reports/animals` | — | Exportar animales (Excel) |
| GET | `/cuyes/reports/consolidated` | — | Exportar consolidado multigranja (Excel) |
| GET | `/cuyes/reports/females` | — | Exportar hembras reproductoras (Excel) |
| GET | `/cuyes/reports/males` | — | Exportar machos reproductores (Excel) |
| GET | `/cuyes/reports/monthly-inventory` | — | Exportar inventario mensual (Excel) |

**Procesos BPMN**

| Método | Ruta | Parámetros (\* obligatorio) | Descripción |
|----------|--------------------------|--------------------------|----------------------|
| GET | `/cuyes/procesos/resumen` | — | Resumen por fase del flujo BPMN (Crianza → Reproducción → Ventas) |

<!-- api:fin -->

## Anexo B. Puertos de repositorio e implementaciones {.unnumbered}

| Puerto | Implementación | Tecnología |
|------------------------------------------|--------------------------|------------|
| `AuthRepositoryPort`, `UsersRepositoryPort`, `FarmsRepositoryPort`, `SpeciesRepositoryPort`, `AuditRepositoryPort` | `*Repository` en `platform/infrastructure` | Prisma |
| `AreasRepositoryPort`, `RecintosRepositoryPort`, `AnimalsRepositoryPort`, `WeighingsRepositoryPort`, `TreatmentsRepositoryPort`, `MortalityRepositoryPort` | `*Repository` en `platform/infrastructure` | SQL parametrizado |
| `CatalogsRepositoryPort` | `CatalogsRepository` en `cuyes/infrastructure` | Prisma |
| `BreedingsRepositoryPort`, `BirthsRepositoryPort`, `WeaningsRepositoryPort`, `MovementsRepositoryPort`, `SalesRepositoryPort`, `InventoryRepositoryPort`, `AlertsRepositoryPort`, `RankingRepositoryPort`, `ReportsRepositoryPort` | `*Repository` en `cuyes/infrastructure` | SQL parametrizado |
