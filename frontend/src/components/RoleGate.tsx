'use client';

import { usePathname } from 'next/navigation';
import { Navigate } from '@/lib/navigation';
import type { ReactNode } from 'react';
import type { UserRole } from '@/types/auth';
import { inicioDe, puedeVerRuta } from '@/lib/permisos';

/**
 * Protege las rutas según la tabla de permisos (lib/permisos.ts): si el rol no puede ver la
 * pantalla, lo lleva a su pantalla de inicio. El backend igual responde 403.
 */
export default function RoleGate({ children, userRole }: { children: ReactNode; userRole?: UserRole }) {
  const pathname = usePathname() || '/';
  if (userRole && !puedeVerRuta(userRole, pathname)) {
    return <Navigate to={inicioDe(userRole)} replace />;
  }
  return children;
}
