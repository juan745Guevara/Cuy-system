'use client';

import React, { useMemo, useState } from 'react';
import { page as s, theme } from '@/lib/ui';
import { useFiltros } from '@/lib/useFiltros';
import { BarraFiltros } from './BarraFiltros';

type Animal = {
  id: number;
  codigo: string;
  sexo?: string;
  categoria?: string | null;
  raza?: string | null;
  jaula?: string | null;
  area?: string | null;
};

type Props = {
  animales: Animal[];
  value: number[];
  onChange: (ids: number[]) => void;
};

const SIN_FILTROS = { categoria: '', raza: '', sexo: '', jaula: '', codigo: '' };

const ubicacion = (a: Animal) => [a.area, a.jaula].filter(Boolean).join(' / ');

const opciones = (valores: (string | null | undefined)[]) =>
  [...new Set(valores.filter(Boolean) as string[])].sort((a, b) =>
    a.localeCompare(b, 'es', { numeric: true }),
  );

/**
 * Elige los animales que salen en una venta o mortalidad. Se pueden marcar uno a uno o
 * escribir una cantidad para que se propongan los primeros que cumplen los filtros.
 */
const SelectorAnimales = ({ animales, value, onChange }: Props) => {
  const { filtros: filtro, setFiltros: setFiltro, limpiar, activos } = useFiltros(SIN_FILTROS);
  const [cantidad, setCantidad] = useState('');

  const listas = useMemo(
    () => ({
      categoria: opciones(animales.map((a) => a.categoria)),
      raza: opciones(animales.map((a) => a.raza)),
      jaula: opciones(animales.map(ubicacion)),
    }),
    [animales],
  );

  const visibles = useMemo(() => {
    const codigo = filtro.codigo.replace(/\s+/g, '').toUpperCase();
    return animales.filter(
      (a) =>
        (!filtro.categoria || a.categoria === filtro.categoria) &&
        (!filtro.raza || a.raza === filtro.raza) &&
        (!filtro.sexo || a.sexo === filtro.sexo) &&
        (!filtro.jaula || ubicacion(a) === filtro.jaula) &&
        (!codigo || a.codigo.replace(/\s+/g, '').toUpperCase().includes(codigo)),
    );
  }, [animales, filtro]);

  const marcados = useMemo(() => new Set(value), [value]);
  const pedidos = Number(cantidad);
  const proponible = Number.isInteger(pedidos) && pedidos > 0 && pedidos <= visibles.length;

  const alternar = (id: number) =>
    onChange(marcados.has(id) ? value.filter((v) => v !== id) : [...value, id]);

  const select = (campo: keyof typeof SIN_FILTROS, etiqueta: string, valores: string[]) => (
    <select
      style={s.select}
      aria-label={etiqueta}
      value={filtro[campo]}
      onChange={(e) => setFiltro({ ...filtro, [campo]: e.target.value })}
    >
      <option value="">{etiqueta}: todas</option>
      {valores.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </select>
  );

  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0, width: '100%', minWidth: 0 }}>
      <legend style={{ padding: 0, marginBottom: '0.6rem', fontWeight: 650 }}>
        Animales que salen: {value.length}
      </legend>

      <BarraFiltros activos={activos} onLimpiar={limpiar}>
        {select('categoria', 'Categoría', listas.categoria)}
        {select('raza', 'Raza', listas.raza)}
        <select
          style={s.select}
          aria-label="Sexo"
          value={filtro.sexo}
          onChange={(e) => setFiltro({ ...filtro, sexo: e.target.value })}
        >
          <option value="">Sexo: todos</option>
          <option value="H">Hembras</option>
          <option value="M">Machos</option>
        </select>
        {select('jaula', 'Jaula', listas.jaula)}
        <input
          type="search"
          style={s.input}
          placeholder="Buscar código"
          aria-label="Buscar código"
          value={filtro.codigo}
          onChange={(e) => setFiltro({ ...filtro, codigo: e.target.value })}
        />
      </BarraFiltros>

      <div style={s.row}>
        <input
          style={s.input}
          type="number"
          min="1"
          max={visibles.length}
          placeholder="Cantidad"
          aria-label="Cantidad a proponer"
          value={cantidad}
          onChange={(e) => setCantidad(e.target.value)}
        />
        <button
          type="button"
          style={{ ...s.btnGhost, opacity: proponible ? 1 : 0.5 }}
          disabled={!proponible}
          onClick={() => onChange(visibles.slice(0, pedidos).map((a) => a.id))}
        >
          Proponer animales
        </button>
        <button
          type="button"
          style={{ ...s.btnGhost, opacity: value.length ? 1 : 0.5 }}
          disabled={!value.length}
          onClick={() => onChange([])}
        >
          Quitar selección
        </button>
        <span style={{ color: pedidos > visibles.length ? theme.danger : theme.muted }}>
          {visibles.length} disponibles con estos filtros
        </span>
      </div>

      <div
        style={{
          maxHeight: 240,
          overflowY: 'auto',
          border: `1px solid ${theme.border}`,
          borderRadius: theme.radiusSm,
          background: theme.white,
          marginBottom: '1.1rem',
        }}
      >
        {visibles.length === 0 && (
          <p style={{ margin: 0, padding: '0.8rem 1rem', color: theme.muted }}>
            No hay animales activos con estos filtros.
          </p>
        )}
        {visibles.map((a) => (
          <label
            key={a.id}
            style={{
              display: 'flex',
              gap: '0.7rem',
              alignItems: 'center',
              padding: '0.6rem 1rem',
              cursor: 'pointer',
              borderBottom: `1px solid ${theme.creamDeep}`,
              background: marcados.has(a.id) ? theme.cream : 'transparent',
            }}
          >
            <input type="checkbox" checked={marcados.has(a.id)} onChange={() => alternar(a.id)} />
            <strong>{a.codigo}</strong>
            <span style={s.muted}>
              {[a.sexo === 'H' ? 'Hembra' : 'Macho', a.categoria, a.raza, ubicacion(a)]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};

export default SelectorAnimales;
