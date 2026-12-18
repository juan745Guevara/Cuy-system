/**
 * Grupos de roles de la matriz de permisos (docs/actores.md, sección 4).
 * El alcance por granja lo aplican LoadUserFarmsGuard y FarmAccessGuard.
 * El frontend repite esta matriz en src/lib/permisos.ts para decidir qué mostrar.
 */
export const ROLES = ['superadmin', 'admin', 'encargado', 'supervisor', 'auxiliar'] as const;
export type Rol = (typeof ROLES)[number];

/** Crean granjas. */
export const SOLO_SUPERADMIN: Rol[] = ['superadmin'];
/** Configuran la granja: áreas, jaulas, catálogos, plazos, rangos, ponderación y cuentas. */
export const ADMINISTRAN: Rol[] = ['superadmin', 'admin'];
/** Registran el ciclo, las salidas y sus anulaciones. */
export const OPERAN: Rol[] = ['superadmin', 'admin', 'encargado'];
/** Registran el manejo diario: pesajes, tratamientos y traslados. */
export const REGISTRAN_MANEJO: Rol[] = ['superadmin', 'admin', 'encargado', 'auxiliar'];
/** Transfieren entre granjas y consultan el consolidado y la auditoría. */
export const SUPERVISAN: Rol[] = ['superadmin', 'admin', 'supervisor'];
/** Consultan ventas y transferencias entre granjas, y exportan a Excel. */
export const CONSULTAN_SALIDAS: Rol[] = ['superadmin', 'admin', 'encargado', 'supervisor'];

/** Para las consultas abiertas a todos que incluyen datos de ventas o transferencias. */
export const consultaSalidas = (rol: Rol): boolean => CONSULTAN_SALIDAS.includes(rol);
