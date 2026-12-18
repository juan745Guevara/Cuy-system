# Entregable 4 — Documento integrado, repositorio y sustentación

Entrega final del curso Diseño Detallado de Software (Unidad IV, semana 16). Reúne el documento completo (secciones 1 a 8 y anexos), el repositorio de código funcional y la sustentación.

## Qué se entrega

| Producto | Dónde | Formato de entrega |
|------------------|------------------------------------------|------------------------------|
| Documento de Diseño Detallado | `../ENTREGABLE_FINAL.docx`, generado con `node tools/build.mjs` | PDF exportado desde Word: `ENTREGABLE4_CuySystem_[Apellidos].pdf` |
| Repositorio de código | https://github.com/juan745Guevara/Cuy-system | Enlace (con acceso para el docente) |
| Prototipo interactivo | https://www.figma.com/design/cMLTMaUL7Gae391lrUI8w2 | Enlace (compartido como «cualquiera con el enlace puede ver») |
| Presentación | Pendiente | PPT o similar: problema, solución, diseño y resultados |

## Requisitos del PDF y dónde se cumplen

| # | Requisito (Entregable 4) | Dónde está |
|---|------------------------------------------|------------------------------------------|
| 1 | Documento completo integrado (1-8) | `ENTREGABLE_FINAL.docx`; fuentes en `secciones/`, `entrega_02/` y `entrega_03/` |
| 2 | Diagrama de clases de diseño | Sección 3.4 |
| 3 | Diagramas de secuencia | Sección 3.5 (CU-01, CU-02 y CU-03) |
| 4 | Patrones de diseño aplicados | Sección 3.8 |
| 5 | Aplicación de GRASP | Sección 3.6 |
| 6 | Evaluación ISO 25010 | Sección 6.2 (y 3.1 para las decisiones de arquitectura) |
| 7 | Coherencia entre perspectivas | Sección 6.1 |
| 8 | Conclusiones y trabajo futuro | Sección 7 |
| 9 | Código fuente funcional (todas las capas) | `backend/` y `frontend/`; prueba de concepto CU-01 en la sección 6.3 |
| 10 | README | `README.md` en la raíz del repositorio |
| 11 | Documentación del código | Comentarios en español en servicios, repositorios, componentes y `lib/` |
| 12 | Pruebas básicas | `backend/test/` (145) y `frontend/test/` (30); se ejecutan en cada pull request |
| 13 | Presentación | Pendiente |
| 14 | Defensa oral | Semana 16 |

## Antes de entregar

1. Mergear todas las ramas de la issue #68 y la #69 (permisos).
2. Regenerar el documento: `cd docs/entregable_final && node tools/build.mjs`.
3. Abrir `ENTREGABLE_FINAL.docx`, actualizar el índice (Ctrl + E y F9), revisar figuras y tablas, y exportar a PDF con el nombre indicado.
4. Comprobar que el docente puede abrir el repositorio y el archivo de Figma.
5. Preparar la presentación y ensayar la demostración del caso de uso CU-01.
