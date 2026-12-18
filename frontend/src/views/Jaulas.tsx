'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { propositoLabel } from '@/lib/areas';
import { FormModal, ModalSection, SelectField, fieldFull, fieldLabel } from '@/components/FormModal';
import { mensajeDeError } from '@/lib/errores';
import { confirmar } from '@/components/Confirmaciones';
import { BotonesDialogo, Dialogo } from '@/components/Dialogo';
import { BarraFiltros, FiltroTexto, SinResultados } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto } from '@/lib/filtros';

import { usePuede } from '@/components/SoloSi';
type Jaula = { id: number; codigo: string; [campo: string]: unknown };
type Ocupante = { id: number; codigo: string; sexo?: string };

const emptyForm = () => ({ codigo: '', capacidad: '', id_area: null as number | null });

/** Jaulas de la granja · control de capacidad. El área es opcional. */
const FILTROS = { texto: '', area: '' };

const Jaulas = () => {
  const p = usePuede();
  const [jaulas, setJaulas] = useState([]);
  const [areas, setAreas] = useState([]);
  const flt = useFiltros(FILTROS, 'jaulas');
  const fl = flt.filtros;
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [modal, setModal] = useState<null | { mode: 'crear' } | { mode: 'editar'; jaula: Jaula }>(null);
  const [form, setForm] = useState(emptyForm);
  const [ocupantes, setOcupantes] = useState<null | { jaula: Jaula; data: Ocupante[] }>(null);

  const load = useCallback(async () => {
    try {
      const [j, a] = await Promise.all([api.get('/recintos'), api.get('/areas')]);
      setJaulas(j.data);
      setAreas(a.data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudieron cargar las jaulas'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const abrirCrear = () => {
    setError('');
    setOk('');
    setForm(emptyForm());
    setModal({ mode: 'crear' });
  };

  const abrirEditar = (j) => {
    setError('');
    setOk('');
    setForm({
      codigo: j.codigo,
      capacidad: j.capacidad_maxima != null ? String(j.capacidad_maxima) : '',
      id_area: j.id_area ?? null,
    });
    setModal({ mode: 'editar', jaula: j });
  };

  const cerrarModal = useCallback(() => setModal(null), []);
  const cerrarOcupantes = useCallback(() => setOcupantes(null), []);

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    const body = {
      codigo: form.codigo.trim(),
      capacidad_maxima: form.capacidad ? Number(form.capacidad) : null,
      id_area: form.id_area,
    };
    try {
      if (modal?.mode === 'editar') {
        await api.patch(`/recintos/${modal.jaula.id}`, body);
        setOk(`Jaula ${body.codigo} actualizada`);
      } else {
        await api.post('/recintos', body);
        setOk(`Jaula ${body.codigo} creada`);
      }
      setModal(null);
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo guardar'));
    }
  };

  const eliminar = async (j) => {
    setError('');
    setOk('');
    const confirmado = await confirmar({
      titulo: `¿Eliminar la jaula ${j.codigo}?`,
      mensaje: 'Deja de aparecer en las listas; su historial se conserva.',
      aceptar: 'Eliminar',
      peligro: true,
    });
    if (!confirmado) return;
    try {
      await api.patch(`/recintos/${j.id}/deactivate`);
      setOk(`Jaula ${j.codigo} eliminada`);
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo eliminar'));
    }
  };

  const verAnimales = async (j) => {
    setError('');
    try {
      const { data } = await api.get(`/recintos/${j.id}/animals`);
      setOcupantes({ jaula: j, data });
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudieron cargar los animales'));
    }
  };

  const sobrecupo = jaulas.filter(
    (j) => j.capacidad_maxima != null && Number(j.ocupacion) > Number(j.capacidad_maxima)
  );

  const ocupLabel = (j) => {
    const occ = j.ocupacion ?? 0;
    return j.capacidad_maxima != null ? `${occ} / ${j.capacidad_maxima}` : String(occ);
  };

  const visibles = jaulas.filter((x) => contieneTexto(fl.texto, x.codigo) && (!fl.area || (fl.area === 'sin' ? !x.id_area : String(x.id_area) === fl.area)));

  return (
    <div style={s.wrap}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', marginBottom: '0.5rem' }}>
        <div>
          <h1 style={{ ...s.title, marginBottom: '0.35rem' }}>Jaulas</h1>
          <p style={{ ...s.sub, marginBottom: 0 }}>Jaulas de la granja.</p>
        </div>
        {p('estructura_administrar') && (
          <button type="button" style={{ ...s.btn, marginTop: '0.25rem' }} onClick={abrirCrear}>
            + Nueva jaula
          </button>
        )}
      </div>
      {error && !modal && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      {sobrecupo.length > 0 && (
        <div style={s.error}>
          Jaulas que superan su capacidad:{' '}
          {sobrecupo.map((j) => `${j.codigo} (${j.ocupacion}/${j.capacidad_maxima})`).join(' · ')}
        </div>
      )}

      {modal && (
        <FormModal
          title={modal.mode === 'editar' ? 'Editar jaula' : 'Nueva jaula'}
          onClose={cerrarModal}
          onSubmit={guardar}
          error={error}
          submitLabel={modal.mode === 'editar' ? 'Guardar' : 'Crear jaula'}
        >
          <ModalSection title="Datos de la jaula">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: '0.75rem' }}>
              <div>
                <label htmlFor="jaula-codigo" style={fieldLabel}>Código</label>
                <input
                  id="jaula-codigo"
                  style={fieldFull}
                  required
                  autoFocus
                  placeholder="Ej. LC-01"
                  value={form.codigo}
                  onChange={(e) => setForm({ ...form, codigo: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="jaula-capacidad-maxima" style={fieldLabel}>Capacidad máxima (opcional)</label>
                <input
                  id="jaula-capacidad-maxima"
                  style={fieldFull}
                  type="number"
                  min="1"
                  placeholder="Ej. 10"
                  value={form.capacidad}
                  onChange={(e) => setForm({ ...form, capacidad: e.target.value })}
                />
              </div>
            </div>
            <div style={{ marginTop: '0.85rem' }}>
              <label style={fieldLabel}>Área</label>
              <SelectField
                options={[
                  { value: 0, label: 'Sin área' },
                  ...areas.map((a) => {
                    const prop = a.proposito ? propositoLabel(a.proposito) : '';
                    return {
                      value: a.id as number,
                      label: a.nombre,
                      hint: prop && prop.toLowerCase() !== String(a.nombre).toLowerCase() ? prop : undefined,
                    };
                  }),
                ]}
                value={form.id_area ?? 0}
                onChange={(v) => setForm({ ...form, id_area: v === 0 ? null : v })}
              />
            </div>
          </ModalSection>
        </FormModal>
      )}

      {ocupantes && (
        <Dialogo
          titulo={`Animales en ${ocupantes.jaula.codigo}`}
          onClose={cerrarOcupantes}
          pie={<BotonesDialogo aceptar="Cerrar" onAceptar={cerrarOcupantes} />}
        >
          {ocupantes.data.length === 0 ? (
            <p style={{ margin: 0, color: theme.muted }}>La jaula está vacía.</p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {ocupantes.data.map((a) => (
                <span
                  key={a.id}
                  style={{
                    padding: '0.35rem 0.7rem',
                    borderRadius: 999,
                    border: `1px solid ${theme.border}`,
                    background: theme.cream,
                    fontSize: '0.86rem',
                    fontWeight: 600,
                  }}
                >
                  {a.codigo} · {a.sexo === 'H' ? 'Hembra' : a.sexo === 'M' ? 'Macho' : a.sexo}
                </span>
              ))}
            </div>
          )}
        </Dialogo>
      )}

      <BarraFiltros activos={flt.activos} onLimpiar={flt.limpiar} resultados={visibles.length}>
        <FiltroTexto etiqueta="Buscar jaula" placeholder="Buscar código…" valor={fl.texto} onCambio={(v) => flt.poner('texto', v)} />
        <select style={s.select} aria-label="Filtrar por área" value={fl.area} onChange={(e) => flt.poner('area', e.target.value)}>
          <option value="">Área: todas</option>
          <option value="sin">Sin área</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
            </option>
          ))}
        </select>
      </BarraFiltros>
      <div style={s.tableWrap}>
        <div style={s.tableScroll}><table style={s.table}>
          <thead>
            <tr>
              <th style={s.th}>Código</th>
              <th style={s.th}>Área</th>
              <th style={s.th}>Propósito</th>
              <th style={s.th}>Ocupación</th>
              <th style={s.th}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {jaulas.length === 0 && (
              <tr>
                <td style={{ ...s.td, color: theme.muted }} colSpan={5}>
                  Aún no hay jaulas.
                </td>
              </tr>
            )}
            {visibles.map((j) => (
              <tr key={j.id}>
                <td style={{ ...s.td, fontWeight: 600 }}>{j.codigo}</td>
                <td style={s.td}>{j.area || <span style={s.muted}>Sin área</span>}</td>
                <td style={s.td}>{propositoLabel(j.proposito)}</td>
                <td style={s.td}>{ocupLabel(j)}</td>
                <td style={s.td}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <button type="button" style={{ ...s.btnRow, ...s.btnRowOutline }} onClick={() => verAnimales(j)}>
                      Ver animales
                    </button>
                    {p('estructura_administrar') && (
                      <button type="button" style={{ ...s.btnRow, ...s.btnRowOutline }} onClick={() => abrirEditar(j)}>
                        Editar
                      </button>
                    )}
                    {p('estructura_administrar') && (
                      <button type="button" style={{ ...s.btnRow, ...s.btnRowDanger }} onClick={() => eliminar(j)}>
                        Eliminar
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      {visibles.length === 0 && <SinResultados activos={flt.activos} onLimpiar={flt.limpiar} vacio="Todavía no hay jaulas." />}
      </div>
    </div>
  );
};

export default Jaulas;
