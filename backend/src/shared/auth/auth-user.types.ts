import { Rol } from './roles';

export type AuthUser = {
  id: number;
  email: string;
  rol: Rol;
  nombre: string;
};

export type UserFarm = {
  id: number;
  nombre: string;
  id_especie: number;
  especie: string;
  ubicacion: string | null;
};
