import type { CSSProperties, ReactNode } from 'react';
import { theme } from '@/lib/ui';

/**
 * Campo de formulario con su etiqueta visible encima (#60). El <label> envuelve
 * al control, así que tocar la etiqueta enfoca el campo y el lector de pantalla
 * lo anuncia por su nombre. `obligatorio` añade el asterisco; `ayuda`, una nota debajo.
 */
export function Campo({
  etiqueta,
  obligatorio,
  ayuda,
  ancho,
  style,
  children,
}: {
  etiqueta: ReactNode;
  obligatorio?: boolean;
  ayuda?: ReactNode;
  /** Ancho base dentro de una fila (por defecto 160px; crece y se encoge). */
  ancho?: number;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <label
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 5,
        flex: `1 1 ${ancho ?? 160}px`,
        minWidth: 0,
        ...style,
      }}
    >
      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: theme.maroonDeep }}>
        {etiqueta}
        {obligatorio && (
          <span aria-hidden="true" style={{ color: theme.maroon }}>
            {' '}*
          </span>
        )}
      </span>
      {children}
      {ayuda && <span style={{ fontSize: '0.75rem', color: theme.muted }}>{ayuda}</span>}
    </label>
  );
}
