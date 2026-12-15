'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from '@/lib/navigation';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { useAuth } from '../context/AuthContext';
import { mensajeDeError } from '@/lib/errores';

type Propuesta = {
  id_animal: number;
  codigo: string;
  sexo: 'H' | 'M';
  jaula: string | null;
  categoria_actual: string | null;
  categoria_propuesta: string;
  edad_dias: number;
  plazo_dias: number;
};

const ROLES_CONFIRMAN = ['superadmin', 'admin', 'encargado'];
const capital = (t: string | null) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Sin categoría');

/** Propuestas de cambio de categoría por edad (CUY-02): el encargado las revisa y confirma. */
const CambiosCategoria = () => {
  const { user } = useAuth();
  const puedeConfirmar = ROLES_CONFIRMAN.includes(String(user?.rol));
  const [datos, setDatos] = useState<{ plazos: Record<string, number>; propuestas: Propuesta[] } | null>(null);
  const [elegidos, setElegidos] = useState<Set<number>>(new Set());
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/cuyes/catalogs/transitions');
      setDatos(data);
      setElegidos(new Set());
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudieron cargar las propuestas'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const propuestas = useMemo(() => datos?.propuestas || [], [datos]);
  const todos = propuestas.length > 0 && elegidos.size === propuestas.length;

  const alternar = (id: number) =>
    setElegidos((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const confirmar = async (ids: number[]) => {
    if (!ids.length) return;
    setError('');
    setOk('');
    setGuardando(true);
    try {
      const { data } = await api.post('/cuyes/catalogs/transitions/apply', { ids_animales: ids });
      const codigos = data.animales.map((a) => a.codigo).join(', ');
      setOk(
        `${data.actualizados} animal(es) cambiaron de categoría: ${codigos}` +
          (data.omitidos?.length ? `. ${data.omitidos.length} ya no tenían cambio pendiente.` : ''),
      );
      await load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo confirmar el cambio'));
      await load();
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Cambios de categoría por edad</h1>
      <p style={s.sub}>
        Animales que por su edad ya deberían pasar a otra categoría. Revise cada propuesta y confírmela;
        nada cambia hasta que la confirme.
      </p>

      {datos && (
        <p style={{ color: theme.muted, marginTop: 0 }}>
          Plazos de la granja: gazapo → recría a los <strong>{datos.plazos.edad_recria} días</strong>; recría →
          reproductora o reproductor a los <strong>{datos.plazos.edad_empadre} días</strong> (edad de empadre).{' '}
          <Link to="/alertas/plazos" style={{ color: theme.maroon }}>
            Cambiar plazos
          </Link>
        </p>
      )}

      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <div style={s.card}>
        {!datos ? (
          <p style={{ margin: 0 }}>Cargando…</p>
        ) : propuestas.length === 0 ? (
          <p style={{ margin: 0 }}>No hay cambios de categoría pendientes. Todos los animales están en la categoría de su edad.</p>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
              <strong>{propuestas.length} propuesta(s)</strong>
              {puedeConfirmar && (
                <button
                  type="button"
                  style={s.btn}
                  disabled={guardando || elegidos.size === 0}
                  onClick={() => confirmar([...elegidos])}
                >
                  Confirmar seleccionados ({elegidos.size})
                </button>
              )}
            </div>
            <div style={s.tableScroll}>
              <table style={s.table}>
                <thead>
                  <tr>
                    {puedeConfirmar && (
                      <th style={s.th}>
                        <input
                          type="checkbox"
                          aria-label="Elegir todos"
                          checked={todos}
                          onChange={() =>
                            setElegidos(todos ? new Set() : new Set(propuestas.map((p) => p.id_animal)))
                          }
                        />
                      </th>
                    )}
                    <th style={s.th}>Código</th>
                    <th style={s.th}>Sexo</th>
                    <th style={s.th}>Jaula</th>
                    <th style={s.th}>Edad</th>
                    <th style={s.th}>Categoría actual</th>
                    <th style={s.th}>Pasa a</th>
                    {puedeConfirmar && <th style={s.th} />}
                  </tr>
                </thead>
                <tbody>
                  {propuestas.map((p) => (
                    <tr key={p.id_animal}>
                      {puedeConfirmar && (
                        <td style={s.td}>
                          <input
                            type="checkbox"
                            aria-label={`Elegir ${p.codigo}`}
                            checked={elegidos.has(p.id_animal)}
                            onChange={() => alternar(p.id_animal)}
                          />
                        </td>
                      )}
                      <td style={s.td}>{p.codigo}</td>
                      <td style={s.td}>{p.sexo === 'H' ? 'Hembra' : 'Macho'}</td>
                      <td style={s.td}>{p.jaula || '—'}</td>
                      <td style={s.td}>
                        {p.edad_dias} días <span style={{ color: theme.muted }}>(plazo {p.plazo_dias})</span>
                      </td>
                      <td style={s.td}>{capital(p.categoria_actual)}</td>
                      <td style={s.td}>
                        <strong>{capital(p.categoria_propuesta)}</strong>
                      </td>
                      {puedeConfirmar && (
                        <td style={s.td}>
                          <button
                            type="button"
                            style={s.btnGhost}
                            disabled={guardando}
                            onClick={() => confirmar([p.id_animal])}
                          >
                            Confirmar
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!puedeConfirmar && (
              <p style={{ color: theme.muted, marginBottom: 0 }}>
                Solo el encargado o el administrador pueden confirmar los cambios.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default CambiosCategoria;
