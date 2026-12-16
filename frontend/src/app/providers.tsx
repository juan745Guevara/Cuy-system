'use client';

import { AuthProvider } from '@/context/AuthContext';
import { Confirmaciones } from '@/components/Confirmaciones';
import type { ReactNode } from 'react';

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      {children}
      <Confirmaciones />
    </AuthProvider>
  );
}
