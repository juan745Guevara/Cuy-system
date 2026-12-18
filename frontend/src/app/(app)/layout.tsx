'use client';

import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Navigate } from '@/lib/navigation';
import Layout from '@/components/Layout';
import RoleGate from '@/components/RoleGate';
import { necesitaGranja } from '@/lib/permisos';

export default function AuthenticatedLayout({ children }) {
  const { token, loading, granjaActiva, user } = useAuth();
  const pathname = usePathname() || '/';

  if (loading) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Cargando sesión…</div>;
  }
  if (!token || !user) return <Navigate to="/login" replace />;
  if (!granjaActiva && necesitaGranja(user.rol, pathname)) return <Navigate to="/seleccionar-granja" replace />;

  return (
    <RoleGate userRole={user.rol}>
      <Layout>{children}</Layout>
    </RoleGate>
  );
}
