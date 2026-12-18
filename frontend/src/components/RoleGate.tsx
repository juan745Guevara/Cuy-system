'use client';

import { usePathname } from 'next/navigation';
import { Navigate } from '@/lib/navigation';
import type { ReactNode } from 'react';
import type { UserRole } from '@/types/auth';
import { INICIO, rutaPermitida } from '@/lib/permisos';

/** Redirige al inicio si el rol no puede ver la ruta (lib/permisos.ts). */
export default function RoleGate({ children, userRole }: { children: ReactNode; userRole?: UserRole }) {
  const pathname = usePathname() || '/';
  if (!rutaPermitida(userRole, pathname)) return <Navigate to={INICIO} replace />;
  return children;
}
