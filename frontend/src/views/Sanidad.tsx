'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import { page as s } from '@/lib/ui';
import { listarAnimales } from '@/lib/animales';
import SelectorAnimal from '@/components/SelectorAnimal';
import { clearDraft, loadDraft, saveDraft } from '@/lib/draftForm';
import { hoyLocal, fechaCorta } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { pedirMotivo } from '@/components/Confirmaciones';
import { Campo } from '@/components/Campo';
import { BarraFiltros, FiltroFechas, FiltroTexto, SinResultados } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto, enRango } from '@/lib/filtros';

import { SoloSi } from '@/components/SoloSi';
import { usePuede } from '@/components/SoloSi';
const DRAFT_KEY = 'draft:sanidad';

const emptyForm = () => ({
  tipo: 'curativo',
  producto: '',
  dosis: '',
  via: '',
  fecha_inicio: hoyLocal(),
  duracion_dias: 3,
  diagnostico: '',
  responsable: '',
  id_animal: '',
  id_recinto: '',
  id_area: '',
});

/** Registrar tratamientos · historial sanitario */
const FILTRO_CURSO = { area: '' };
const FILTROS_HISTORIAL = { texto: '', tipo: '', estado: '', desde: '', hasta: '' };

const Sanidad = () => {
  const p = usePuede();
  const [lista, setLista] = useState([]);
  const [enCurso, setEnCurso] = useState([]);
  const [animales, setAnimales] = useState([]);
  const [areas, setAreas] = useState([]);
  const [jaulas, setJaulas] = useState([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const curso = useFiltros(FILTRO_CURSO, 'sanidad-curso');
  const filtroArea = curso.filtros.area;
  const hist = useFiltros(FILTROS_HISTORIAL, 'sanidad-historial');
  const historial = useMemo(() => {
    const f = hist.filtros;
    return lista.filter(
      (t) =>
        contieneTexto(f.texto, t.producto, t.diagnostico) &&
        (!f.tipo || t.tipo === f.tipo) &&
        (!f.estado || t.estado === f.estado) &&
        enRango(t.fecha_inicio, f.desde, f.hasta),
    );
  }, [lista, hist.filtros]);
  const estados = useMemo(() => [...new Set(lista.map((t) => t.estado).filter(Boolean))].sort(), [lista]);
  const [form, setForm] = useState(() => ({ ...emptyForm(), ...loadDraft(DRAFT_KEY) }));

  const load = useCallback(async () => {
    try {
      const paramsCurso = filtroArea ? { id_area: filtroArea } : {};
      const [t, c, a, ar, j] = await Promise.all([
        api.get('/treatments'),
        api.get('/treatments/in-progress', { params: paramsCurso }),
        listarAnimales(),
        api.get('/areas'),
        api.get('/recintos'),
      ]);
      setLista(t.data);
      setEnCurso(c.data);
      setAnimales(a);
      setAreas(ar.data);
      setJaulas(j.data);
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar'));
    }
  }, [filtroArea]);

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
    try {
      const { data } = await api.post('/treatments', {
        ...form,
        id_animal: form.id_animal ? Number(form.id_animal) : null,
        id_recinto: form.id_recinto ? Number(form.id_recinto) : null,
        id_area: form.id_area ? Number(form.id_area) : null,
        duracion_dias: Number(form.duracion_dias),
      });
      setOk(`Tratamientos registrados: ${data.registrados}`);
      clearDraft(DRAFT_KEY);
      setForm(emptyForm());
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo registrar'));
    }
  };

  const complete = async (id) => {
    const motivo = await pedirMotivo({ titulo: 'Cerrar tratamiento', etiqueta: 'Motivo de cierre', aceptar: 'Cerrar tratamiento' });
    // Cancelar no cierra el tratamiento.
    if (motivo === null) return;
    try {
      await api.patch(`/treatments/${id}/complete`, { motivo_cierre: motivo });
      setOk('Tratamiento cerrado');
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cerrar'));
    }
  };

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Sanidad</h1>
      <p style={s.sub}>Tratamientos preventivos y curativos</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <SoloSi permiso="sanidad_registrar" aviso="Su rol solo permite consultar esta información.">
        <form onSubmit={crear} style={s.card}>
          <div style={s.rowCampos}>
            <Campo etiqueta="Tipo" obligatorio ancho={130}>
              <select
                style={s.select}
                value={form.tipo}
                onChange={(e) => setForm({ ...form, tipo: e.target.value })}
              >
                <option value="preventivo">Preventivo</option>
                <option value="curativo">Curativo</option>
              </select>
            </Campo>
            <Campo etiqueta="Producto" obligatorio>
              <input
                style={s.input}
                required
                placeholder="Ej. ivermectina"
                value={form.producto}
                onChange={(e) => setForm({ ...form, producto: e.target.value })}
              />
            </Campo>
            <Campo etiqueta="Dosis" ancho={120}>
              <input
                style={s.input}
                placeholder="Ej. 0,2 ml"
                value={form.dosis}
                onChange={(e) => setForm({ ...form, dosis: e.target.value })}
              />
            </Campo>
            <Campo etiqueta="Vía" ancho={120}>
              <input
                style={s.input}
                placeholder="Ej. oral"
                value={form.via}
                onChange={(e) => setForm({ ...form, via: e.target.value })}
              />
            </Campo>
            <Campo etiqueta="Fecha de inicio" obligatorio ancho={150}>
              <input
                style={s.input}
                type="date"
                required
                value={form.fecha_inicio}
                onChange={(e) => setForm({ ...form, fecha_inicio: e.target.value })}
              />
            </Campo>
            <Campo etiqueta="Duración (días)" obligatorio ancho={120}>
              <input
                style={s.input}
                type="number"
                min="1"
                required
                placeholder="Ej. 5"
                value={form.duracion_dias}
                onChange={(e) => setForm({ ...form, duracion_dias: e.target.value })}
              />
            </Campo>
          </div>
          <p style={{ ...s.sub, margin: '0 0 0.5rem' }}>Aplicar a un animal, a una jaula completa o a un área completa.</p>
          <div style={s.rowCampos}>
            <Campo etiqueta="Animal">
              <SelectorAnimal
                animales={animales}
                placeholder="Ninguno"
                etiqueta={null}
                value={form.id_animal}
                onChange={(v) => setForm({ ...form, id_animal: v })}
              />
            </Campo>
            <Campo etiqueta="Jaula completa">
              <select
                style={s.select}
                value={form.id_recinto}
                onChange={(e) => setForm({ ...form, id_recinto: e.target.value })}
              >
                <option value="">Ninguna</option>
                {jaulas.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.codigo}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Área completa">
              <select
                style={s.select}
                value={form.id_area}
                onChange={(e) => setForm({ ...form, id_area: e.target.value })}
              >
                <option value="">Ninguna</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Diagnóstico o motivo" ancho={200}>
              <input
                style={s.input}
                placeholder="Ej. sarna"
                value={form.diagnostico}
                onChange={(e) => setForm({ ...form, diagnostico: e.target.value })}
              />
            </Campo>
            <button type="submit" style={s.btn}>
              Registrar
            </button>
          </div>
        </form>
      </SoloSi>

      <div style={s.card}>
        <h3 style={{ marginTop: 0 }}>En curso</h3>
        <BarraFiltros activos={curso.activos} onLimpiar={curso.limpiar} resultados={enCurso.length}>
          <select
            style={s.select}
            aria-label="Filtrar por área"
            value={filtroArea}
            onChange={(e) => curso.poner('area', e.target.value)}
          >
            <option value="">Todas las áreas</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </select>
        </BarraFiltros>
        <div style={s.tableScroll}><table style={s.table}>
          <thead>
            <tr>
              <th style={s.th}>Producto</th>
              <th style={s.th}>Animal</th>
              <th style={s.th}>Área</th>
              <th style={s.th}>Inicio</th>
              <th style={s.th}>Término</th>
              <th style={s.th}></th>
            </tr>
          </thead>
          <tbody>
            {enCurso.map((t) => (
              <tr key={t.id}>
                <td style={s.td}>{t.producto}</td>
                <td style={s.td}>{t.codigo || 'grupo'}</td>
                <td style={s.td}>{t.area || '—'}</td>
                <td style={s.td}>{fechaCorta(t.fecha_inicio)}</td>
                <td style={s.td}>{fechaCorta(t.fecha_termino) || '—'}</td>
                <td style={s.td}>
                  {p('sanidad_registrar') && (
                    <button type="button" style={s.btnDanger} onClick={() => complete(t.id)}>
                      Terminar
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
        {enCurso.length === 0 && (
          <SinResultados activos={curso.activos} onLimpiar={curso.limpiar} vacio="No hay tratamientos en curso." />
        )}
      </div>

      <h3>Historial</h3>
      <BarraFiltros activos={hist.activos} onLimpiar={hist.limpiar} resultados={historial.length}>
        <FiltroTexto etiqueta="Buscar producto o diagnóstico" placeholder="Buscar producto…" valor={hist.filtros.texto} onCambio={(v) => hist.poner('texto', v)} />
        <select style={s.select} aria-label="Filtrar por tipo" value={hist.filtros.tipo} onChange={(e) => hist.poner('tipo', e.target.value)}>
          <option value="">Tipo: todos</option>
          <option value="preventivo">Preventivo</option>
          <option value="curativo">Curativo</option>
        </select>
        <select style={s.select} aria-label="Filtrar por estado" value={hist.filtros.estado} onChange={(e) => hist.poner('estado', e.target.value)}>
          <option value="">Estado: todos</option>
          {estados.map((e) => (
            <option key={e} value={e}>
              {e.charAt(0).toUpperCase() + e.slice(1).replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <FiltroFechas desde={hist.filtros.desde} hasta={hist.filtros.hasta} onCambio={hist.poner} />
      </BarraFiltros>
      <div style={s.tableScroll}><table style={s.table}>
        <thead>
          <tr>
            <th style={s.th}>Tipo</th>
            <th style={s.th}>Producto</th>
            <th style={s.th}>Estado</th>
            <th style={s.th}>Inicio</th>
            <th style={s.th}>Término</th>
          </tr>
        </thead>
        <tbody>
          {historial.map((t) => (
            <tr key={t.id}>
              <td style={s.td}>{t.tipo}</td>
              <td style={s.td}>{t.producto}</td>
              <td style={s.td}>{t.estado}</td>
              <td style={s.td}>{fechaCorta(t.fecha_inicio)}</td>
              <td style={s.td}>{fechaCorta(t.fecha_termino) || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {historial.length === 0 && <SinResultados activos={hist.activos} onLimpiar={hist.limpiar} vacio="Todavía no hay tratamientos." />}
    </div>
  );
};

export default Sanidad;
