'use client';

import type { CSSProperties, ReactNode } from 'react';
import { page as s, theme } from '@/lib/ui';
import { textoResultados } from '@/lib/filtros';
import { Campo } from './Campo';

/**
 * Barra de filtros de una lista (#64): los filtros, cuántos resultados hay y
 * «Limpiar filtros (n)», que aparece solo cuando hay alguno activo.
 */
export function BarraFiltros({
  activos,
  onLimpiar,
  resultados,
  children,
  style,
}: {
  activos: number;
  onLimpiar: () => void;
  /** Filas que quedan con los filtros; si se omite no se muestra el contador. */
  resultados?: number;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div role="search" style={{ ...s.rowCampos, ...style }}>
      {children}
      {activos > 0 && (
        <button type="button" style={s.btnGhost} onClick={onLimpiar}>
          Limpiar filtros ({activos})
        </button>
      )}
      {resultados != null && (
        <span aria-live="polite" style={{ color: theme.muted, padding: '0.66rem 0' }}>
          {textoResultados(resultados)}
        </span>
      )}
    </div>
  );
}

/** Rango de fechas «Desde» y «Hasta» (ambos incluidos). */
export function FiltroFechas({
  desde,
  hasta,
  onCambio,
}: {
  desde: string;
  hasta: string;
  onCambio: (campo: 'desde' | 'hasta', valor: string) => void;
}) {
  return (
    <>
      <Campo etiqueta="Desde" ancho={150} style={{ flexGrow: 0 }}>
        <input
          style={s.input}
          type="date"
          value={desde}
          max={hasta || undefined}
          onChange={(e) => onCambio('desde', e.target.value)}
        />
      </Campo>
      <Campo etiqueta="Hasta" ancho={150} style={{ flexGrow: 0 }}>
        <input
          style={s.input}
          type="date"
          value={hasta}
          min={desde || undefined}
          onChange={(e) => onCambio('hasta', e.target.value)}
        />
      </Campo>
    </>
  );
}

/** Caja de búsqueda por texto; el nombre accesible sale de `etiqueta`. */
export function FiltroTexto({
  etiqueta,
  valor,
  onCambio,
  placeholder,
}: {
  etiqueta: string;
  valor: string;
  onCambio: (valor: string) => void;
  placeholder?: string;
}) {
  return (
    <input
      type="search"
      style={s.input}
      aria-label={etiqueta}
      placeholder={placeholder ?? `${etiqueta}…`}
      value={valor}
      onChange={(e) => onCambio(e.target.value)}
    />
  );
}

/** Mensaje cuando la lista queda vacía; con filtros activos ofrece limpiarlos. */
export function SinResultados({
  activos,
  onLimpiar,
  vacio = 'Todavía no hay registros.',
}: {
  activos: number;
  onLimpiar: () => void;
  vacio?: string;
}) {
  return (
    <p style={{ color: theme.muted, margin: '0.9rem 0' }}>
      {activos > 0 ? (
        <>
          Ningún registro coincide con los filtros.{' '}
          <button
            type="button"
            onClick={onLimpiar}
            style={{ background: 'none', border: 0, padding: 0, color: theme.maroon, fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
          >
            Limpiar filtros
          </button>
        </>
      ) : (
        vacio
      )}
    </p>
  );
}
