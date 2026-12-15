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
  required?: boolean;
  style?: CSSProperties;
};

/** Desplegable para elegir un animal por su código. */
const SelectorAnimal = ({ animales, value, onChange, placeholder = 'Animal', required, style }: Props) => (
  <select
    style={style ?? s.select}
    aria-label={placeholder}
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
