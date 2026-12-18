# Conclusiones y trabajo futuro

## Conclusiones

1. **El diseño resolvió el problema de la unidad.** Los procesos que la Facultad de Zootecnia llevaba en fichas y hojas de cálculo (empadres, partos, destetes, ventas, mortalidad e inventario) quedaron en un sistema que calcula los plazos, impide los datos imposibles y genera los reportes con las plantillas oficiales. Con las cifras de la unidad, el resumen de inventario cuadra (cierre 2025: 244 + 929 − 327 − 352 = 494), y una prueba automática lo verifica.

2. **El monolito modular con Clean Architecture fue la elección adecuada.** Las operaciones críticas tocan varias tablas a la vez (un parto crea crías, pesos, mortalidad y auditoría) y se resolvieron con transacciones locales, sin la complejidad de un sistema distribuido. La separación en capas se cumple en el código: la aplicación no conoce Prisma y el dominio no conoce NestJS, de modo que cambiar el acceso a datos de SQL a Prisma solo tocó la infraestructura.

3. **Normalizar el modelo de datos mejoró la calidad del sistema, no solo del diagrama.** Llevar el esquema a 3FN eliminó datos que podían contradecirse (como las preñadas escritas a mano en el empadre) y obligó a guardar cada salida de animal en su tabla de detalle. Eso permitió anular ventas y mortalidades devolviendo cada animal a su estado anterior.

4. **La interfaz se diseñó para el personal de la granja, y la auditoría la mejoró.** El vocabulario de la unidad, los componentes únicos y las confirmaciones explícitas responden a las heurísticas de Nielsen. Revisar la interfaz contra WCAG 2.1 encontró siete problemas reales, entre ellos un error que impedía registrar un animal en una jaula llena. Se corrigieron y quedaron protegidos por pruebas.

5. **Las tres perspectivas son coherentes porque comparten el vocabulario y los contratos.** El mismo nombre identifica un concepto en el glosario, la tabla, el servicio y la pantalla; el backend devuelve el campo que falló y la interfaz lo señala; el tema visual del código es el mismo del prototipo en Figma.

6. **Las pruebas automatizadas sostienen el diseño.** Las 188 pruebas (153 del backend y 35 del frontend) se ejecutan en cada cambio junto con la verificación de tipos y el despliegue con Docker, y cada error corregido agregó la prueba que lo reproduce.

## Limitaciones

- La evaluación de desempeño se hizo con datos de demostración, no con el volumen de un año de producción.
- La interfaz no se evaluó todavía con usuarios reales de la unidad.
- Los permisos están repartidos entre backend, frontend y documentación, y no coinciden del todo (issue #69).
- El caso de uso de sanidad (CU-05) no tiene pruebas automatizadas.

## Trabajo futuro

| Mejora | Motivo | Sección relacionada |
|------------------|--------------------------------------------|----------------|
| Una sola matriz de permisos por rol, usada por backend y frontend, con pruebas de 403 por endpoint. | Seguridad y coherencia entre lo que se muestra y lo que se permite. | 5.2, 6.2 (#69) |
| Tipar los puertos de repositorio con los contratos del Anexo A. | Hoy aceptan `any`, y el compilador no verifica el contrato. | 3.1, 3.6 |
| Mover reglas del empadre, la venta y la jaula a entidades del dominio. | Dar a cada entidad la responsabilidad de su propia validez (experto en información). | 3.6 |
| Escribir la auditoría dentro de la transacción de la operación. | Que nunca quede una operación sin su registro. | 3.5 |
| Pruebas unitarias de todos los casos de uso con puertos falsos, empezando por sanidad. | Pruebas más rápidas y sin base de datos. | 6.2 |
| Medir el desempeño con el volumen estimado de un año y con varios usuarios a la vez. | Confirmar la estimación de la sección 4.5. | 4.5, 6.2 |
| Pruebas de usabilidad con el personal de la unidad. | Validar las decisiones de la sección 5 con sus usuarios reales. | 5.1 |
| Registro sin conexión, con sincronización posterior. | Hoy, ante un corte de conexión, solo se conserva el borrador del formulario (RNF-16). | 5.3 |
| Un segundo módulo de especie (por ejemplo, conejos). | Validar en la práctica la extensión por módulo sin modificar `platform`. | 3.1, 3.8 |
| Dividir los componentes más grandes (`Layout.tsx`, `Dashboard.tsx`). | Facilitar su mantenimiento y sus pruebas. | 6.2 |
