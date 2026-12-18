/**
 * Matriz de permisos por rol (issue #69). Es la única fuente de verdad del backend:
 * cada endpoint que escribe o que no todos pueden leer usa `@Roles(...PERMISOS.<acción>)`.
 * El frontend tiene la misma tabla en `frontend/src/lib/permisos.ts`; una prueba
 * (`frontend/test/permisos.test.mjs`) falla si las dos no coinciden.
 *
 * Documentada en docs/actores.md (sección 4). El superadmin solo administra usuarios y
 * granjas: además, `SuperadminScopeGuard` le bloquea cualquier otra ruta.
 */

export const ROLES = ['superadmin', 'admin', 'encargado', 'supervisor', 'auxiliar'] as const;
export type Rol = (typeof ROLES)[number];

/** Roles que trabajan dentro de una granja (todos menos el superadmin). */
const OPERATIVOS: Rol[] = ['admin', 'encargado', 'supervisor', 'auxiliar'];

export const PERMISOS = {
  /** Consultar animales, eventos, inventario, alertas y estructura de la granja. */
  consultar: OPERATIVOS,
  /** Alta y edición de animales, reproductores y cambios de categoría. */
  animales_registrar: ['admin', 'encargado'],
  /** Empadres, partos y destetes. */
  reproduccion_registrar: ['admin', 'encargado'],
  pesajes_registrar: ['admin', 'encargado', 'auxiliar'],
  sanidad_registrar: ['admin', 'encargado', 'auxiliar'],
  /** Traslados entre jaulas de la misma granja. */
  traslados_registrar: ['admin', 'encargado', 'auxiliar'],
  /** Transferencia de animales a otra granja (el supervisor la autoriza). */
  transferencias_registrar: ['admin', 'encargado', 'supervisor'],
  mortalidad_registrar: ['admin', 'encargado'],
  ventas_consultar: ['admin', 'encargado', 'supervisor'],
  ventas_registrar: ['admin', 'encargado'],
  /** Conteo físico de inventario por jaula. */
  inventario_contar: ['admin', 'encargado'],
  reportes_exportar: ['admin', 'encargado', 'supervisor'],
  consolidado_consultar: ['admin', 'supervisor'],
  /** Atender alertas y marcar animales del ranking para descarte. */
  alertas_atender: ['admin', 'encargado'],
  /** Plazos de alertas, ponderación del ranking y rangos de peso. */
  configurar: ['admin'],
  catalogos_administrar: ['admin'],
  /** Áreas y jaulas. */
  estructura_administrar: ['admin'],
  auditoria: ['admin'],
  usuarios_administrar: ['superadmin', 'admin'],
  granjas_asignar_usuarios: ['superadmin', 'admin'],
  granjas_administrar: ['superadmin'],
} as const satisfies Record<string, readonly Rol[]>;

export type Accion = keyof typeof PERMISOS;

export function puede(rol: string | null | undefined, accion: Accion): boolean {
  return !!rol && (PERMISOS[accion] as readonly string[]).includes(rol);
}
