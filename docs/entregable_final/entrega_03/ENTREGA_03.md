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

![Hub de Eventos: tarjetas con la misma forma, color de acento por categoría y filtro por categoría (semejanza y proximidad)](entrega_03/capturas/hub-eventos.png)

![Panel: indicadores en tarjetas (región común), ciclo biológico en pasos continuos y ocupación de jaulas con color según el estado](entrega_03/capturas/panel.png)

![Registro de partos: cada etiqueta sobre su campo y los pesos de las crías agrupados por sexo (proximidad)](entrega_03/capturas/partos.png)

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

![Mensaje de error en lenguaje del usuario, que indica qué corregir (heurística 9)](entrega_03/capturas/error-parto.png)

![Confirmación antes de una acción destructiva: el fondo se oscurece, el botón peligroso va en rojo y Cancelar tiene el foco (heurísticas 3 y 5; figura y fondo)](entrega_03/capturas/confirmacion.png)

![Lista de animales con un filtro activo: «Limpiar filtros (1)» y el número de resultados (heurísticas 1 y 3)](entrega_03/capturas/filtros-activos.png)

## Diagrama de navegación

Al iniciar sesión, el sistema dirige a cada usuario según su rol. Quien tiene acceso a varias granjas elige primero con cuál trabajar; luego llega al panel. El menú lateral lleva a las secciones, y cada sección (hub) agrupa sus pantallas en tarjetas. El control de acceso se aplica en dos lugares: el frontend oculta y bloquea las rutas no permitidas (`RoleGate`) y el backend rechaza con 403 cualquier petición fuera del rol.

```mermaid {caption="Diagrama de navegación entre pantallas"}
flowchart LR
    login["Inicio de sesión"] --> rol{"Rol"}
    rol -- superadmin --> usuarios["Usuarios y cuentas"]
    usuarios <--> granjas["Granjas"]
    rol -- "admin · encargado<br/>supervisor · auxiliar" --> selg{"¿Más de una<br/>granja?"}
    selg -- sí --> elegir["Seleccionar granja"] --> panel
    selg -- no --> panel["Panel"]
    panel --- menu(("Menú"))
    menu --> flujo["Flujo de procesos"]
    menu --> eventos["Hub Eventos"]
    menu --> ventas["Ventas<br/>(sin auxiliar)"]
    menu --> registro["Hub Animales y manejo"]
    menu --> estructura["Hub Estructura"]
    menu --> inventario["Inventario"]
    menu --> buscar["Búsqueda global"]
    menu --> config["Hub Configuración"]
    eventos --> ev1["Empadres · Partos · Destetes<br/>Mortalidad · Pesajes · Sanidad<br/>Alertas · Ranking"]
    registro --> rg1["Registro de animales · Hembras y machos<br/>reproductores · Cambios de categoría · Traslados"]
    estructura --> es1["Áreas · Jaulas"]
    config --> cf1["Catálogos"]
    config --> cf2["Usuarios · Auditoría<br/>(solo admin)"]
```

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

![Boceto del panel: indicadores, ciclo productivo y mapa de jaulas](entrega_03/capturas/boceto-panel.png)

![Boceto del hub de una sección: buscador, categorías, aviso y tarjetas](entrega_03/capturas/boceto-hub.png)

![Boceto del formulario de parto: zona de mensajes, campos con etiqueta, pesos por sexo y lista debajo](entrega_03/capturas/boceto-parto.png)

![Boceto de una lista con filtros: acciones, barra de filtros con contador y tabla con acciones por fila](entrega_03/capturas/boceto-lista.png)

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

![Inicio de sesión](entrega_03/capturas/login.png)

![Flujo de procesos: las tres fases de la granja con sus indicadores del mes y los pasos que llevan a cada pantalla](entrega_03/capturas/flujo.png)

![Asistente de empadre en tres pasos](entrega_03/capturas/empadres.png)

![Registro de venta: selección de animales con filtros y comprobante obligatorio](entrega_03/capturas/ventas.png)

### Adaptación a dispositivos

La interfaz es adaptable (*responsive*) y no tiene una versión aparte para móviles. Se diseñó para tres anchos:

| Dispositivo | Ancho | Cambios de la interfaz |
|------------------|------------|--------------------------------------------------------|
| Escritorio | 1024 px o más | Menú lateral desplegado con nombres de sección, formularios en varias columnas y tablas completas. |
| Tableta | 768 a 1023 px | Por debajo de 960 px el menú lateral empieza plegado (solo íconos) y se despliega con un botón; los encabezados de las tablas no se parten y la tabla se desplaza en horizontal dentro de su contenedor. |
| Teléfono | Menos de 768 px | El menú lateral se convierte en un cajón que se abre desde una barra superior; los campos ocupan todo el ancho y usan letra de 16 px (evita el zoom automático de iOS al escribir); las celdas reducen su margen; los botones y tarjetas se apilan. |

Los títulos usan tamaños fluidos (`clamp()`) que crecen con el ancho de la pantalla, y las imágenes nunca superan el ancho de su contenedor.

![Panel en tableta (820 px): menú plegado en íconos e indicadores en dos columnas](entrega_03/capturas/panel-tableta.png)

![Panel en teléfono (390 px): barra superior con botón de menú y tarjetas apiladas](entrega_03/capturas/panel-telefono.png)

![Menú en teléfono: cajón lateral con la sección actual marcada](entrega_03/capturas/menu-telefono.png)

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

![Foco visible al recorrer con Tab: la tarjeta enfocada muestra un contorno granate (WCAG 2.4.7)](entrega_03/capturas/foco-teclado.png)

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

![Corrección 4: la jaula llena pide confirmación antes de registrar el animal](entrega_03/capturas/verif-animales-jaula-llena.png)

![Corrección 5: el campo que rechazó el servidor queda marcado y con el foco; las fechas de la tabla ya están en dd/mm/aaaa](entrega_03/capturas/verif-partos-campo.png)

![Corrección 3: en el teléfono el nombre del sistema ya no queda bajo el botón de cerrar](entrega_03/capturas/verif-menu-telefono.png)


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

