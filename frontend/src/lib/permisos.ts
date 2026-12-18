/**
 * Permisos por rol (issue #69). Es la única fuente del frontend: el menú, las tarjetas de los
 * hubs, la protección de rutas y los botones de cada pantalla preguntan aquí.
 *
 * La tabla es la misma de `backend/src/shared/auth/permisos.ts`; `test/permisos.test.mjs`
 * falla si difieren. El backend sigue siendo la autoridad: esto solo evita mostrar lo que el
 * rol no puede usar.
 */

export const ROLES = ['superadmin', 'admin', 'encargado', 'supervisor', 'auxiliar'] as const;
export type Rol = (typeof ROLES)[number];

const OPERATIVOS: Rol[] = ['admin', 'encargado', 'supervisor', 'auxiliar'];

export const PERMISOS = {
  consultar: OPERATIVOS,
  animales_registrar: ['admin', 'encargado'],
  reproduccion_registrar: ['admin', 'encargado'],
  pesajes_registrar: ['admin', 'encargado', 'auxiliar'],
  sanidad_registrar: ['admin', 'encargado', 'auxiliar'],
  traslados_registrar: ['admin', 'encargado', 'auxiliar'],
  transferencias_registrar: ['admin', 'encargado', 'supervisor'],
  mortalidad_registrar: ['admin', 'encargado'],
  ventas_consultar: ['admin', 'encargado', 'supervisor'],
  ventas_registrar: ['admin', 'encargado'],
  inventario_contar: ['admin', 'encargado'],
  reportes_exportar: ['admin', 'encargado', 'supervisor'],
  consolidado_consultar: ['admin', 'supervisor'],
  alertas_atender: ['admin', 'encargado'],
  configurar: ['admin'],
  catalogos_administrar: ['admin'],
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

/**
 * Permiso para entrar a una pantalla. Las rutas que no aparecen piden `consultar`
 * (todas las pantallas operativas de la granja).
 */
const PERMISO_DE_RUTA: Array<[string, Accion]> = [
  ['/usuarios', 'usuarios_administrar'],
  ['/granjas', 'granjas_administrar'],
  ['/auditoria', 'auditoria'],
  ['/ventas', 'ventas_consultar'],
];

const coincide = (ruta: string, prefijo: string) => ruta === prefijo || ruta.startsWith(`${prefijo}/`);

export function permisoDeRuta(ruta: string): Accion {
  return PERMISO_DE_RUTA.find(([p]) => coincide(ruta || '/', p))?.[1] ?? 'consultar';
}

export function puedeVerRuta(rol: string | null | undefined, ruta: string): boolean {
  return puede(rol, permisoDeRuta(ruta));
}

/** Pantalla a la que va cada rol al entrar o cuando intenta abrir una que no le corresponde. */
export function inicioDe(rol: string | null | undefined): string {
  return rol === 'superadmin' ? '/usuarios' : '/dashboard';
}
