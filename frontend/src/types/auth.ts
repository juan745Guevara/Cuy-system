import type { Rol } from '@/lib/permisos';

export type UserRole = Rol;

export interface AuthUser {
  id: number;
  nombre: string;
  email: string;
  rol: UserRole;
}

export interface UserFarm {
  id: number;
  nombre: string;
  especie?: string;
  id_especie?: number;
  activo?: boolean;
  ubicacion?: string;
  responsable?: string;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
  granjas: UserFarm[];
}

export interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  granjas: UserFarm[];
  granjaActiva: number | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResponse>;
  logout: () => Promise<void>;
  seleccionarGranja: (id: number | null) => void;
  /** Vuelve a pedir las granjas del usuario (después de crear, editar o eliminar una). */
  recargarGranjas: () => Promise<void>;
}
