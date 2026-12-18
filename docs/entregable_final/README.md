# Entregable final — Documento de Diseño Detallado de Software

Documento integrador del curso. Reúne las entregas en la **estructura mínima oficial** (sección IV de `docs/INIDCACIONES TRABAJO FINAL.pdf`) y se genera en Word con un solo comando.

## Estructura de la carpeta

```text
entregable_final/
├── README.md                ← este mapa
├── ENTREGABLE_FINAL.docx    ← documento generado (no editar a mano)
├── ENTREGABLE_FINAL.md      ← misma versión en Markdown, para revisión rápida
├── secciones/               ← texto del documento: secciones 1–3 (versión resumida de la Entrega 1), 6–8 y anexos
├── entrega_01/              ← Entrega 1 tal como se entregó (archivo histórico; no se edita)
├── entrega_02/              ← Entrega 2: ENTREGA_02.md (fuente de la sección 4)
├── entrega_03/              ← Entrega 3: ENTREGA_03.md (fuente de la sección 5) y capturas/
├── entrega_04/              ← Entrega 4: qué se entrega y dónde se cumple cada requisito
└── tools/                   ← build.mjs, caratula.json, make_reference.py (formato), diccionario.mjs, anexo-api.mjs
```

## Cómo generar el Word

```bash
cd docs/entregable_final
node tools/build.mjs
```

Requiere Node.js, Pandoc, Java (PlantUML), Python 3 con `lxml` (`pip install lxml`) y conexión para `npx @mermaid-js/mermaid-cli` la primera vez.

Un solo comando genera los tres documentos con el formato de la UNAS:

| Archivo | Contenido |
|---|---|
| `ENTREGABLE_FINAL.docx` | Documento completo (capítulos I a VIII y anexos) |
| `entrega_03/ENTREGABLE3_CuySystem.docx` | Entregable 3: capítulo V (diseño de GUI), enlaces al prototipo y referencias |
| `entrega_04/ENTREGABLE4_CuySystem.docx` | Entregable 4: subcapítulos 3.4 a 3.8, capítulos VI a VIII, repositorio y requisitos |

Ningún `.docx` se edita a mano: se corrige el Markdown de `secciones/` o de las entregas y se vuelve a ejecutar el script. Los diagramas se escriben como bloques ` ```plantuml {caption="…"} ` o ` ```mermaid {caption="…"} `; el script los convierte en figuras numeradas y solo vuelve a dibujar los que cambian. Al abrir el Word, si el índice aparece vacío: **Ctrl + E** y **F9**.

## Regla de trabajo

- **Una sola fuente por contenido.** Lo que corresponde a la Entrega 2 (o 3) se escribe en su carpeta; el script lo integra en la sección 4 (o 5). El resto se escribe en `secciones/`.
- **La Entrega 1 no se edita.** `secciones/01–03` es su versión resumida y corregida; las observaciones del docente se aplican ahí.
- Sin redundancia entre secciones: el modelo conceptual (2.1) se cita desde el diseño de datos (4), no se repite.

## Mapa de ensamblaje

El documento sigue la estructura mínima oficial completa (secciones 1 a 8 y anexos). Las secciones de las Entregas 3 y 4 ya tienen su archivo y su lugar en `ORDEN` de `tools/build.mjs`; se completan en las ramas de la issue #68. La numeración se ajusta sola.

| Sección del documento | Fuente | Estado |
|---|---|---|
| Carátula e índice | `tools/caratula.json` (índice automático) | ✅ |
| 1. Introducción (caso de negocio, objetivos, alcance) | `secciones/01-introduccion.md` | ✅ |
| 2. Modelo del dominio (conceptual, casos de uso, glosario) | `secciones/02-modelo-dominio.md` | ✅ |
| 3. Diseño de aplicación: 3.1 arquitectura + ISO 25010, 3.2 paquetes, 3.3 componentes, 3.7 SOLID | `secciones/03-diseno-aplicacion.md` | ✅ |
| 3. Diseño de aplicación: 3.4 clases, 3.5 secuencias, 3.6 GRASP, 3.8 patrones | `secciones/03-diseno-aplicacion.md` | ✅ |
| 4. Diseño de datos | `entrega_02/ENTREGA_02.md` (reordenada por el script) | ✅ |
| 5. Diseño de interfaz gráfica de usuario | `entrega_03/ENTREGA_03.md` (capturas en `entrega_03/capturas/`) | ✅ (la navegación por rol se revisa con #69) |
| 6. Integración y calidad | `secciones/06-integracion-calidad.md` | ✅ |
| 7. Conclusiones y trabajo futuro | `secciones/07-conclusiones.md` | ✅ |
| 8. Referencias bibliográficas (APA 7) | `secciones/08-referencias.md` | ✅ |
| Anexo A (API REST) y B (puertos) | `secciones/09-anexos.md` | ✅ |

Correspondencia de la sección 4 con la Entrega 2: 4.1 ← §1 + §2 (ciclo de vida) + §9 (justificación) · 4.2 ← §3 + §4 (normalización) · 4.3 ← §5 · 4.4 ← §6 · 4.5 ← §7 · 4.6 ← §8.

## Formato

Los tres documentos siguen las *Normas de redacción y presentación de documentos científicos* de la UNAS (Resolución N.º 067-2021-CU-R-UNAS). `build.mjs` arma el documento con pandoc y, al final, `tools/formato_unas.py` aplica el formato:

- Times New Roman 12 (texto de tablas en 10), interlineado 1,5 sin espacio anterior y sangría de 1,27 cm.
- Hoja A4 con márgenes de 3 cm (superior e izquierdo) y 2 cm (derecho e inferior).
- Capítulos en página nueva, centrados, en negrita, en mayúsculas y numerados en romanos («I. INTRODUCCIÓN»); subcapítulos «1.1.».
- Número de página arriba a la derecha desde la Introducción, sin imprimirlo en la primera página de cada capítulo.
- Título de cada tabla encima («**Tabla N.** …») y de cada figura debajo («**Figura N.** …»), con índices de contenido, tablas y figuras.

Para cambiar el formato: editar `tools/formato_unas.py`. Datos de la carátula: `tools/caratula.json`. Títulos de las tablas: `tools/titulos_tablas.json`, por apartado y en orden de aparición; una tabla nueva también puede llevar su título en el Markdown con `Table: título`. Al abrir el Word, acepte **actualizar los campos** para que se llenen los índices.

Si el Word está abierto, el script no puede sobrescribirlo: ciérrelo o use `node tools/build.mjs --out otra-ruta.docx`.
