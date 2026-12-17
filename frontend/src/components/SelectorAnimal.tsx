'use client';

import React, { type CSSProperties } from 'react';
import { page as s } from '@/lib/ui';

type Animal = { id: number; codigo: string };

type Props = {
  /** Lista de `listarAnimales`, ya filtrada por sexo y estado. */
  animales: Animal[];
  value: string | number;
  onChange: (id: string) => void;
  /** Texto de la opción vacía, por ejemplo «Hembra» o «Animal (opc.)». */
  placeholder?: string;
  /** Nombre para el lector de pantalla cuando no hay etiqueta visible; `null` dentro de <Campo>. */
  etiqueta?: string | null;
  required?: boolean;
  style?: CSSProperties;
};

/** Desplegable para elegir un animal por su código. */
const SelectorAnimal = ({ animales, value, onChange, placeholder = 'Animal', etiqueta, required, style }: Props) => (
  <select
    style={style ?? s.select}
    aria-label={etiqueta === null ? undefined : (etiqueta ?? placeholder)}
    required={required}
    value={value ?? ''}
    onChange={(e) => onChange(e.target.value)}
  >
    <option value="">{placeholder}</option>
    {animales.map((a) => (
      <option key={a.id} value={a.id}>
        {a.codigo}
      </option>
    ))}
  </select>
);

export default SelectorAnimal;
