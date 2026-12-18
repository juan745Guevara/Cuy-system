/**
 * Única fuente de permisos del frontend, derivada de la matriz de docs/actores.md (sección 4).
 * De aquí salen el menú, las tarjetas, RoleGate, la búsqueda y los botones. Solo decide qué se
 * muestra: la autoridad es el backend (backend/src/shared/auth/roles.ts), y ambos deben coincidir.
 */
export const ROLES = ['superadmin', 'admin', 'encargado', 'supervisor', 'auxiliar'] as const;
export type Rol = (typeof ROLES)[number];

const SOLO_SUPERADMIN: Rol[] = ['superadmin'];
const ADMINISTRAN: Rol[] = ['superadmin', 'admin'];
const OPERAN: Rol[] = ['superadmin', 'admin', 'encargado'];
const REGISTRAN_MANEJO: Rol[] = ['superadmin', 'admin', 'encargado', 'auxiliar'];
const SUPERVISAN: Rol[] = ['superadmin', 'admin', 'supervisor'];
const CONSULTAN_SALIDAS: Rol[] = ['superadmin', 'admin', 'encargado', 'supervisor'];

/** Acciones restringidas. Lo que no está aquí lo puede consultar cualquier rol en su granja. */
export const PERMISOS = {
  'animales.editar': OPERAN,
  'categorias.confirmar': OPERAN,
  /** Empadres, partos, destetes, altas de reproductores y resultado del ciclo. */
  'ciclo.registrar': OPERAN,
  'pesajes.registrar': REGISTRAN_MANEJO,
  'tratamientos.registrar': REGISTRAN_MANEJO,
  'tratamientos.terminar': OPERAN,
  'traslados.registrar': REGISTRAN_MANEJO,
  'transferencias.registrar': SUPERVISAN,
  'mortalidad.registrar': OPERAN,
  'mortalidad.anular': OPERAN,
  'ventas.ver': CONSULTAN_SALIDAS,
  'ventas.registrar': OPERAN,
  'ventas.anular': OPERAN,
  'conteos.registrar': OPERAN,
  'consolidado.ver': SUPERVISAN,
  'excel.exportar': CONSULTAN_SALIDAS,
  'alertas.descartar': OPERAN,
  'plazos.configurar': ADMINISTRAN,
  'ranking.configurar': ADMINISTRAN,
  'ranking.marcar': OPERAN,
  'catalogos.editar': ADMINISTRAN,
  'estructura.editar': ADMINISTRAN,
  'granjas.ver': ADMINISTRAN,
  'granjas.editar': SOLO_SUPERADMIN,
  'usuarios.administrar': ADMINISTRAN,
  'auditoria.ver': SUPERVISAN,
} satisfies Record<string, Rol[]>;

export type Accion = keyof typeof PERMISOS;

export function puede(rol: string | null | undefined, accion: Accion): boolean {
  return (PERMISOS[accion] as string[]).includes(rol ?? '');
}

/** Pantallas que no ven todos los roles. */
export const RUTAS_RESTRINGIDAS: Record<string, Accion> = {
  '/ventas': 'ventas.ver',
  '/usuarios': 'usuarios.administrar',
  '/granjas': 'granjas.ver',
  '/auditoria': 'auditoria.ver',
  '/alertas/plazos': 'plazos.configurar',
};

const contiene = (ruta: string, pathname: string) => pathname === ruta || pathname.startsWith(`${ruta}/`);

export function rutaPermitida(rol: string | null | undefined, pathname: string): boolean {
  if (!(ROLES as readonly string[]).includes(rol ?? '')) return false;
  return Object.entries(RUTAS_RESTRINGIDAS).every(
    ([ruta, accion]) => !contiene(ruta, pathname) || puede(rol, accion),
  );
}

/** El superadmin administra cuentas y granjas sin elegir una: así puede crear la primera. */
const RUTAS_SIN_GRANJA = ['/configuracion', '/usuarios', '/granjas'];

export function necesitaGranja(rol: string | null | undefined, pathname: string): boolean {
  return rol !== 'superadmin' || !RUTAS_SIN_GRANJA.some((r) => contiene(r, pathname));
}

/** Pantalla de inicio de todos los roles; una ruta no permitida redirige aquí. */
export const INICIO = '/dashboard';

type Cuenta = { id: number; rol: string; created_by?: number | null };

/** El superadmin edita cualquier cuenta menos la de otro superadmin; el admin, solo las que creó. */
export function puedeEditarCuenta(quien: { id: number; rol: string } | null | undefined, cuenta: Cuenta): boolean {
  if (quien?.rol === 'superadmin') return cuenta.rol !== 'superadmin' || cuenta.id === quien.id;
  return quien?.rol === 'admin' && cuenta.rol !== 'admin' && cuenta.created_by === quien.id;
}

/** Roles que cada quien puede asignar al crear una cuenta. */
export function rolesQueCrea(rol: string | null | undefined): Rol[] {
  if (rol === 'superadmin') return ['admin', 'encargado', 'supervisor', 'auxiliar'];
  if (rol === 'admin') return ['encargado', 'supervisor', 'auxiliar'];
  return [];
}
