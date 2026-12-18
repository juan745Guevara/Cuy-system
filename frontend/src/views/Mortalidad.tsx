'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api, { clearApiCache } from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { listarAnimales } from '@/lib/animales';
import SelectorAnimales from '@/components/SelectorAnimales';
import { clearDraft, loadDraft, saveDraft } from '@/lib/draftForm';
import { hoyLocal } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { usePermisos } from '../context/AuthContext';
import { pedirMotivo } from '@/components/Confirmaciones';
import { Campo } from '@/components/Campo';
import { BarraFiltros, FiltroFechas, FiltroTexto, SinResultados } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto, enRango } from '@/lib/filtros';

const DRAFT_KEY = 'draft:mortalidad';

const emptyForm = () => ({
  id_animales: [],
  fecha: hoyLocal(),
  causa: '',
  id_recinto: '',
});

/** Mortalidad y bajas */
const FILTROS = { texto: '', estado: '', desde: '', hasta: '' };

const Mortalidad = () => {
  const puede = usePermisos();
  const [lista, setLista] = useState([]);
  const flt = useFiltros(FILTROS, 'mortalidad');
  const fl = flt.filtros;
  const [animales, setAnimales] = useState([]);
  const [jaulas, setJaulas] = useState([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [form, setForm] = useState(() => ({ ...emptyForm(), ...loadDraft(DRAFT_KEY) }));

  const load = useCallback(async () => {
    try {
      const [m, a, j] = await Promise.all([
        api.get('/mortality'),
        listarAnimales(),
        api.get('/recintos'),
      ]);
      setLista(m.data);
      const activos = a;
      setAnimales(activos);
      // Un borrador puede traer animales que ya salieron de la granja.
      const vigentes = new Set(activos.map((x) => x.id));
      setForm((f) => ({ ...f, id_animales: f.id_animales.filter((id) => vigentes.has(id)) }));
      setJaulas(j.data);
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    saveDraft(DRAFT_KEY, form);
  }, [form]);

  const crear = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    if (!form.id_animales.length) {
      setError('Seleccione los animales que salen.');
      return;
    }
    try {
      await api.post('/mortality', {
        fecha: form.fecha,
        id_animales: form.id_animales,
        causa: form.causa || null,
        id_recinto: form.id_recinto ? Number(form.id_recinto) : null,
      });
      setOk(`Mortalidad registrada: ${form.id_animales.length} animal(es) dados de baja`);
      clearDraft(DRAFT_KEY);
      setForm(emptyForm());
      load();
    } catch (err) {
      const data = err.response?.data;
      if (data?.campo === 'id_animales' && err.response?.status === 409) {
        setError('Algún animal ya no está en la población. Se actualizó la lista: revise la selección.');
        clearApiCache();
        load();
        return;
      }
      setError(data?.error || data?.message || 'No se pudo registrar la mortalidad');
    }
  };

  const anular = async (registro) => {
    const motivo = await pedirMotivo({
      titulo: `Anular la mortalidad N.º ${registro.id}`,
      mensaje: 'El registro queda anulado y sus animales vuelven a la granja.',
      etiqueta: 'Motivo de la anulación',
      aceptar: 'Anular',
      peligro: true,
      obligatorio: true,
      placeholder: 'Ej. registro duplicado',
    });
    if (motivo === null) return;
    setError('');
    setOk('');
    try {
      const { data } = await api.post(`/audit/void/mortality/${registro.id}`, { motivo });
      setOk(`Registro N.º ${registro.id} anulado. Animales devueltos a la granja: ${data.animales_reactivados?.length || 0}`);
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo anular'));
    }
  };

  const visibles = lista.filter((x) => contieneTexto(fl.texto, x.causa, ...(x.animales || [])) && (!fl.estado || (fl.estado === 'anulado') === Boolean(x.anulado)) && enRango(x.fecha, fl.desde, fl.hasta));

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Mortalidad</h1>
      <p style={s.sub}>Registro de bajas por muerte</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      {puede('mortalidad.registrar') && (
        <form onSubmit={crear} style={{ ...s.cardRow, alignItems: 'flex-end' }}>
          <SelectorAnimales
            animales={animales}
            value={form.id_animales}
            onChange={(id_animales) => setForm((f) => ({ ...f, id_animales }))}
          />
          <Campo etiqueta="Fecha" obligatorio ancho={150}>
            <input
              style={s.input}
              type="date"
              required
              value={form.fecha}
              onChange={(e) => setForm({ ...form, fecha: e.target.value })}
            />
          </Campo>
          <Campo etiqueta="Jaula">
            <select
              style={s.select}
              value={form.id_recinto}
              onChange={(e) => setForm({ ...form, id_recinto: e.target.value })}
            >
              <option value="">La del animal</option>
              {jaulas.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.area ? `${j.area} / ` : ''}
                  {j.codigo}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Causa" ancho={200}>
            <input
              style={s.input}
              placeholder="Ej. neumonía"
              value={form.causa}
              onChange={(e) => setForm({ ...form, causa: e.target.value })}
            />
          </Campo>
          <button type="submit" style={s.btn}>
            Registrar
          </button>
        </form>
      )}

      <BarraFiltros activos={flt.activos} onLimpiar={flt.limpiar} resultados={visibles.length}>
        <FiltroTexto etiqueta="Buscar animal o causa" placeholder="Buscar código o causa…" valor={fl.texto} onCambio={(v) => flt.poner('texto', v)} />
        <select style={s.select} aria-label="Filtrar por estado" value={fl.estado} onChange={(e) => flt.poner('estado', e.target.value)}>
          <option value="">Estado: todos</option>
          <option value="vigente">Vigentes</option>
          <option value="anulado">Anuladas</option>
        </select>
        <FiltroFechas desde={fl.desde} hasta={fl.hasta} onCambio={flt.poner} />
      </BarraFiltros>
      <div style={s.tableScroll}><table style={s.table}>
        <thead>
          <tr>
            <th style={s.th}>N.º</th>
            <th style={s.th}>Fecha</th>
            <th style={s.th}>Cantidad</th>
            <th style={s.th}>Animales</th>
            <th style={s.th}>Categoría</th>
            <th style={s.th}>Clasificación</th>
            <th style={s.th}>Causa</th>
            <th style={s.th}>Estado</th>
            {puede('mortalidad.anular') && <th style={s.th} />}
          </tr>
        </thead>
        <tbody>
          {visibles.map((m) => (
            <tr key={m.id} style={m.anulado ? { opacity: 0.55 } : undefined}>
              <td style={s.td}>{m.id}</td>
              <td style={s.td}>{String(m.fecha).slice(0, 10)}</td>
              <td style={s.td}>{m.cantidad}</td>
              <td style={s.td}>{m.animales?.length ? m.animales.join(', ') : '—'}</td>
              <td style={s.td}>{m.categoria || '—'}</td>
              <td style={s.td}>{m.clasificacion || '—'}</td>
              <td style={s.td}>{m.causa || '—'}</td>
              <td style={s.td}>
                {m.anulado ? 'Anulada' : 'Vigente'}
                {m.anulado && m.motivo_anulacion && (
                  <div style={{ fontSize: '0.8rem', color: theme.muted }}>{m.motivo_anulacion}</div>
                )}
              </td>
              {puede('mortalidad.anular') && (
                <td style={s.td}>
                  {!m.anulado && (
                    <button type="button" style={{ ...s.btnRow, ...s.btnRowDanger }} onClick={() => anular(m)}>
                      Anular
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table></div>
      {visibles.length === 0 && <SinResultados activos={flt.activos} onLimpiar={flt.limpiar} vacio="Todavía no hay muertes registradas." />}
    </div>
  );
};

export default Mortalidad;
