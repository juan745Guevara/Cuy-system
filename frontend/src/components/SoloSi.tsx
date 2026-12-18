'use client';

import type { ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { puede, type Accion } from '@/lib/permisos';

/** ¿Puede el usuario de la sesión hacer esta acción? (lib/permisos.ts) */
export function usePuede(): (accion: Accion) => boolean {
  const { user } = useAuth();
  return (accion) => puede(user?.rol, accion);
}

/**
 * Muestra su contenido solo si el rol de la sesión tiene el permiso. Con `aviso`, en lugar
 * de no mostrar nada explica que el rol solo consulta (para formularios de registro).
 */
export function SoloSi({ permiso, children, aviso }: { permiso: Accion; children: ReactNode; aviso?: ReactNode }) {
  const permitido = usePuede()(permiso);
  if (permitido) return <>{children}</>;
  if (!aviso) return null;
  return (
    <p role="note" style={{ color: 'var(--fz-muted)', margin: '0 0 1rem' }}>
      {aviso}
    </p>
  );
}
