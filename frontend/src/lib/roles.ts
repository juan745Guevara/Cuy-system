import type { UserRole } from '@/types/auth';
import { inicioDe, puedeVerRuta } from '@/lib/permisos';

export const isSuperadmin = (rol?: UserRole | null): boolean => rol === 'superadmin';

/** Pantalla principal del superadmin (solo administración de cuentas y granjas). */
export const SUPERADMIN_HOME = inicioDe('superadmin');

/** ¿Puede el superadmin abrir esta ruta? Sale de la tabla de permisos (lib/permisos.ts). */
export function isSuperadminRouteAllowed(pathname: string): boolean {
  return puedeVerRuta('superadmin', pathname || '/');
}
