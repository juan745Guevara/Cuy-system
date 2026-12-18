'use client';

import { useAuth } from '@/context/AuthContext';
import { Navigate } from '@/lib/navigation';
import Layout from '@/components/Layout';
import RoleGate from '@/components/RoleGate';
import { isSuperadmin } from '@/lib/roles';


export default function AuthenticatedLayout({ children }) {
  const { token, loading, granjaActiva, user } = useAuth();
  const superadmin = isSuperadmin(user?.rol);

  if (loading) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Cargando sesión…</div>;
  }
  if (!token) return <Navigate to="/login" replace />;
  if (!superadmin && !granjaActiva) return <Navigate to="/seleccionar-granja" replace />;

  return (
    <RoleGate userRole={user?.rol}>
      <Layout>{children}</Layout>
    </RoleGate>
  );
}
