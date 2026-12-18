'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s } from '@/lib/ui';
import { listarAnimales } from '@/lib/animales';
import SelectorAnimal from '@/components/SelectorAnimal';
import { clearDraft, loadDraft, saveDraft } from '@/lib/draftForm';
import { hoyLocal, fechaCorta } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { nombreConProposito, propositoLabel } from '@/lib/areas';
import { Campo } from '@/components/Campo';
import { BarraFiltros, FiltroFechas, FiltroTexto, SinResultados } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto, enRango } from '@/lib/filtros';

import { SoloSi } from '@/components/SoloSi';
const DRAFT_KEY = 'draft:movimientos';

const emptyForm = () => ({
  fecha: hoyLocal(),
  id_area_destino: '',
  id_recinto_destino: '',
  ids_animales: [],
  id_recinto_origen_completa: '',
  motivo: '',
  confirmar_capacidad: false,
  confirmar_area: false,
  id_granja_destino: '',
  id_animal_hist: '',
  id_recinto_hist: '',
  fecha_jaula: hoyLocal(),
});

/** Traslados, historial de movimientos, avisos de capacidad/área y transfers entre granjas */
const FILTROS = { texto: '', tipo: '', desde: '', hasta: '' };

const Movimientos = () => {
  const [tab, setTab] = useState('relocate');
  const [animals, setAnimals] = useState([]);
  const [cages, setCages] = useState([]);
  const [areas, setAreas] = useState([]);
  const [farms, setFarms] = useState([]);
  const [recent, setRecent] = useState([]);
  const flt = useFiltros(FILTROS, 'movimientos');
  const fl = flt.filtros;
  const tiposMov = [...new Set(recent.map((m) => m.tipo).filter(Boolean))].sort();
  const recientes = recent.filter(
    (m) =>
      contieneTexto(fl.texto, m.codigo, m.jaula_origen, m.jaula_destino) &&
      (!fl.tipo || m.tipo === fl.tipo) &&
      enRango(m.fecha, fl.desde, fl.hasta),
  );
  const [overCap, setOverCap] = useState([]);
  const [outOfArea, setOutOfArea] = useState([]);
  const [history, setHistory] = useState([]);
  const [cageOccupancy, setCageOccupancy] = useState(null);
  const [destCages, setDestCages] = useState([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [form, setForm] = useState(() => ({ ...emptyForm(), ...loadDraft(DRAFT_KEY) }));

  const load = useCallback(async () => {
    try {
      const [a, j, ar, m, sc, fa, g] = await Promise.all([
        listarAnimales(),
        api.get('/recintos'),
        api.get('/areas'),
        api.get('/cuyes/movements'),
        api.get('/cuyes/movements/overcapacity'),
        api.get('/cuyes/movements/out-of-area'),
        api.get('/farms').catch(() => ({ data: [] })),
      ]);
      setAnimals(a);
      setCages(j.data);
      setAreas(ar.data);
      setRecent(m.data);
      setOverCap(sc.data);
      setOutOfArea(fa.data);
      setFarms(g.data.data || g.data || []);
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

  const cagesForDest = form.id_area_destino
    ? cages.filter((j) => String(j.id_area) === String(form.id_area_destino))
    : cages;

  const toggleAnimal = (id) => {
    setForm((f) => ({
      ...f,
      ids_animales: f.ids_animales.includes(id)
        ? f.ids_animales.filter((x) => x !== id)
        : [...f.ids_animales, id],
    }));
  };

  const applyConfirm = (d) => {
    if (d?.requiere_confirmacion === 'capacidad') {
      setForm((f) => ({ ...f, confirmar_capacidad: true }));
      setError(`${d.error}. Confirme capacidad y reintente.`);
      return true;
    }
    if (d?.requiere_confirmacion === 'area') {
      setForm((f) => ({ ...f, confirmar_area: true }));
      setError(`${d.error}. Indique motivo, confirme área y reintente.`);
      return true;
    }
    return false;
  };

  const submitTraslado = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      const { data } = await api.post('/cuyes/movements/relocate', {
        fecha: form.fecha,
        id_recinto_destino: Number(form.id_recinto_destino),
        ids_animales: form.ids_animales,
        id_recinto_origen_completa: form.id_recinto_origen_completa
          ? Number(form.id_recinto_origen_completa)
          : null,
        motivo: form.motivo || null,
        confirmar_capacidad: form.confirmar_capacidad,
        confirmar_area: form.confirmar_area,
      });
      setOk(`Trasladados: ${data.trasladados}`);
      clearDraft(DRAFT_KEY);
      setForm(emptyForm());
      load();
    } catch (err) {
      const d = err.response?.data;
      if (err.response?.status === 409 && applyConfirm(d)) return;
      setError(d?.error || 'No se pudo trasladar');
    }
  };

  const submitTransferencia = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      const { data } = await api.post('/cuyes/movements/transfer', {
        fecha: form.fecha,
        id_granja_destino: Number(form.id_granja_destino),
        id_recinto_destino: Number(form.id_recinto_destino),
        ids_animales: form.ids_animales,
        motivo: form.motivo,
        confirmar_capacidad: form.confirmar_capacidad,
      });
      setOk(`Transferidos: ${data.transferidos}`);
      setForm((f) => ({
        ...f,
        ids_animales: [],
        confirmar_capacidad: false,
        motivo: '',
      }));
      load();
    } catch (err) {
      const d = err.response?.data;
      if (err.response?.status === 409 && applyConfirm(d)) return;
      setError(d?.error || 'No se pudo transferir');
    }
  };

  const onDestFarm = async (id) => {
    setForm((f) => ({
      ...f,
      id_granja_destino: id,
      id_recinto_destino: '',
      confirmar_capacidad: false,
    }));
    setDestCages([]);
    if (!id) return;
    try {
      const { data } = await api.get(`/cuyes/movements/destination-cages/${id}`);
      setDestCages(data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudieron cargar jaulas destino'));
    }
  };

  const loadHistory = async () => {
    if (!form.id_animal_hist) return;
    try {
      const { data } = await api.get(`/cuyes/movements/animal/${form.id_animal_hist}`);
      setHistory(data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar historial'));
    }
  };

  const loadCageOccupancy = async () => {
    if (!form.id_recinto_hist) return;
    try {
      const { data } = await api.get(`/cuyes/movements/cage/${form.id_recinto_hist}`, {
        params: { fecha: form.fecha_jaula },
      });
      setCageOccupancy(data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar ocupación'));
    }
  };

  const activeFarm = localStorage.getItem('farmId') || '';

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Movimientos</h1>
      <p style={s.sub}>Traslados dentro de la granja, transferencias a otra granja e historial.</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <div style={s.row}>
        {[
          ['relocate', 'Traslado'],
          ['transfer', 'Transferencia'],
          ['historial', 'Historial'],
          ['avisos', 'Avisos'],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            style={tab === k ? s.btn : s.btnGhost}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'relocate' && (
        <SoloSi permiso="traslados_registrar">
          <form onSubmit={submitTraslado} style={s.card}>
            <p style={s.sub}>Elija área y luego jaula de destino</p>
            <div style={s.rowCampos}>
              <Campo etiqueta="Fecha" obligatorio ancho={150}>
                <input
                  style={s.input}
                  type="date"
                  required
                  value={form.fecha}
                  onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                />
              </Campo>
              <Campo etiqueta="Área de destino">
                <select
                  style={s.select}
                  value={form.id_area_destino}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      id_area_destino: e.target.value,
                      id_recinto_destino: '',
                    })
                  }
                >
                  <option value="">Todas las áreas</option>
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {nombreConProposito(a.nombre, a.proposito)}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Jaula de destino" obligatorio>
                <select
                  style={s.select}
                  required
                  value={form.id_recinto_destino}
                  onChange={(e) => setForm({ ...form, id_recinto_destino: e.target.value })}
                >
                  <option value="">Elija una jaula</option>
                  {cagesForDest.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.area} · {j.codigo} ({j.ocupacion}/{j.capacidad_maxima ?? '∞'})
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="O mover una jaula completa">
                <select
                  style={s.select}
                  value={form.id_recinto_origen_completa}
                  onChange={(e) => setForm({ ...form, id_recinto_origen_completa: e.target.value })}
                >
                  <option value="">No, elegir animales</option>
                  {cages.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.area} · {j.codigo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Motivo" obligatorio={!!form.confirmar_area} ancho={200}>
                <input
                  style={s.input}
                  required={!!form.confirmar_area}
                  placeholder="Ej. separación por peso"
                  value={form.motivo}
                  onChange={(e) => setForm({ ...form, motivo: e.target.value })}
                />
              </Campo>
            </div>
            <div style={{ maxHeight: 180, overflow: 'auto', marginBottom: '0.75rem' }}>
              {animals.map((a) => (
                <label key={a.id} style={{ display: 'block', fontSize: '0.9rem' }}>
                  <input
                    type="checkbox"
                    checked={form.ids_animales.includes(a.id)}
                    onChange={() => toggleAnimal(a.id)}
                  />{' '}
                  {a.codigo} ({a.sexo}) · {a.jaula || '—'}
                </label>
              ))}
            </div>
            {(form.confirmar_capacidad || form.confirmar_area) && (
              <p style={s.sub}>
                Confirme{form.confirmar_capacidad ? ' capacidad' : ''}
                {form.confirmar_area ? ' área (indique motivo)' : ''} y reintente.
              </p>
            )}
            <button type="submit" style={s.btn}>
              Registrar traslado
            </button>
          </form>
        </SoloSi>
      )}

      {tab === 'transfer' && (
        <SoloSi permiso="transferencias_registrar">
          <form onSubmit={submitTransferencia} style={s.card}>
            <p style={s.sub}>Misma especie · supervisor/admin</p>
            <div style={s.rowCampos}>
              <Campo etiqueta="Fecha" obligatorio ancho={150}>
                <input
                  style={s.input}
                  type="date"
                  required
                  value={form.fecha}
                  onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                />
              </Campo>
              <Campo etiqueta="Granja de destino" obligatorio>
                <select
                  style={s.select}
                  required
                  value={form.id_granja_destino}
                  onChange={(e) => onDestFarm(e.target.value)}
                >
                  <option value="">Elija una granja</option>
                  {farms
                    .filter((g) => String(g.id) !== String(activeFarm))
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.especie || ''} · {g.nombre}
                      </option>
                    ))}
                </select>
              </Campo>
              <Campo etiqueta="Jaula de destino" obligatorio>
                <select
                  style={s.select}
                  required
                  value={form.id_recinto_destino}
                  onChange={(e) => setForm({ ...form, id_recinto_destino: e.target.value })}
                >
                  <option value="">Elija una jaula</option>
                  {destCages.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.area} · {j.codigo} ({j.ocupacion}/{j.capacidad_maxima ?? '∞'})
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Motivo" obligatorio ancho={200}>
                <input
                  style={s.input}
                  required
                  placeholder="Ej. préstamo a la granja 2"
                  value={form.motivo}
                  onChange={(e) => setForm({ ...form, motivo: e.target.value })}
                />
              </Campo>
            </div>
            <div style={{ maxHeight: 180, overflow: 'auto', marginBottom: '0.75rem' }}>
              {animals.map((a) => (
                <label key={a.id} style={{ display: 'block', fontSize: '0.9rem' }}>
                  <input
                    type="checkbox"
                    checked={form.ids_animales.includes(a.id)}
                    onChange={() => toggleAnimal(a.id)}
                  />{' '}
                  {a.codigo}
                </label>
              ))}
            </div>
            {form.confirmar_capacidad && (
              <p style={s.sub}>Capacidad excedida: confirme reenviando el formulario.</p>
            )}
            <button type="submit" style={s.btn}>
              Transferir
            </button>
          </form>
        </SoloSi>
      )}

      {tab === 'historial' && (
        <div style={s.card}>
          <h3 style={{ marginTop: 0 }}>Recorrido del animal</h3>
          <div style={s.row}>
            <SelectorAnimal
              animales={animals}
              placeholder="Animal"
              value={form.id_animal_hist}
              onChange={(v) => setForm({ ...form, id_animal_hist: v })}
            />
            <button type="button" style={s.btn} onClick={loadHistory}>
              Ver historial
            </button>
          </div>
          <div style={s.tableScroll}><table style={s.table}>
            <thead>
              <tr>
                <th style={s.th}>Fecha</th>
                <th style={s.th}>Tipo</th>
                <th style={s.th}>Origen</th>
                <th style={s.th}>Destino</th>
                <th style={s.th}>Área dest.</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td style={s.td}>{fechaCorta(h.fecha)}</td>
                  <td style={s.td}>{h.tipo}</td>
                  <td style={s.td}>
                    {h.granja_origen || ''} {h.jaula_origen || '—'}
                    {h.area_origen ? ` (${h.area_origen})` : ''}
                  </td>
                  <td style={s.td}>
                    {h.granja_destino || ''} {h.jaula_destino || '—'}
                  </td>
                  <td style={s.td}>{h.area_destino || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table></div>

          <h3>Ocupación de jaula en una fecha</h3>
          <div style={s.rowCampos}>
            <Campo etiqueta="Jaula">
              <select
                style={s.select}
                value={form.id_recinto_hist}
                onChange={(e) => setForm({ ...form, id_recinto_hist: e.target.value })}
              >
                <option value="">Elija una jaula</option>
                {cages.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.area} · {j.codigo}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Fecha" ancho={150}>
              <input
                style={s.input}
                type="date"
                value={form.fecha_jaula}
                onChange={(e) => setForm({ ...form, fecha_jaula: e.target.value })}
              />
            </Campo>
            <button type="button" style={s.btn} onClick={loadCageOccupancy}>
              Consultar
            </button>
          </div>
          {cageOccupancy && (
            <div>
              <p style={s.sub}>
                {cageOccupancy.jaula?.area} / {cageOccupancy.jaula?.codigo} al{' '}
                {cageOccupancy.fecha}: {(cageOccupancy.en_fecha || []).length} animal(es)
              </p>
              <ul>
                {(cageOccupancy.en_fecha || []).map((a) => (
                  <li key={a.id}>
                    {a.codigo} ({a.sexo}) {a.categoria || ''}
                  </li>
                ))}
              </ul>
              <p style={s.sub}>Hoy en la jaula: {(cageOccupancy.actuales || []).length}</p>
            </div>
          )}

          <h3>Últimos de la granja</h3>
          <BarraFiltros activos={flt.activos} onLimpiar={flt.limpiar} resultados={recientes.length}>
            <FiltroTexto etiqueta="Buscar animal o jaula" placeholder="Buscar código o jaula…" valor={fl.texto} onCambio={(v) => flt.poner('texto', v)} />
            <select style={s.select} aria-label="Filtrar por tipo" value={fl.tipo} onChange={(e) => flt.poner('tipo', e.target.value)}>
              <option value="">Tipo: todos</option>
              {tiposMov.map((t) => (
                <option key={t} value={t}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
            <FiltroFechas desde={fl.desde} hasta={fl.hasta} onCambio={flt.poner} />
          </BarraFiltros>
          <div style={s.tableScroll}><table style={s.table}>
            <thead>
              <tr>
                <th style={s.th}>Fecha</th>
                <th style={s.th}>Código</th>
                <th style={s.th}>Tipo</th>
                <th style={s.th}>De → A</th>
              </tr>
            </thead>
            <tbody>
              {recientes.map((m) => (
                <tr key={m.id}>
                  <td style={s.td}>{fechaCorta(m.fecha)}</td>
                  <td style={s.td}>{m.codigo}</td>
                  <td style={s.td}>{m.tipo}</td>
                  <td style={s.td}>
                    {m.jaula_origen || '—'} → {m.jaula_destino || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {recientes.length === 0 && (
            <SinResultados activos={flt.activos} onLimpiar={flt.limpiar} vacio="Todavía no hay movimientos." />
          )}
        </div>
      )}

      {tab === 'avisos' && (
        <div>
          <div style={s.card}>
            <h3 style={{ marginTop: 0 }}>Jaulas sobre capacidad</h3>
            {overCap.length === 0 ? (
              <p>Ninguna</p>
            ) : (
              <ul>
                {overCap.map((j) => (
                  <li key={j.id}>
                    {j.area} · {j.codigo}: {j.ocupacion}/{j.capacidad_maxima}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div style={s.card}>
            <h3 style={{ marginTop: 0 }}>Animales fuera de área</h3>
            {outOfArea.length === 0 ? (
              <p>Ninguno</p>
            ) : (
              <ul>
                {outOfArea.map((a) => (
                  <li key={a.id}>
                    {a.codigo} en {a.area}/{a.jaula} (esperado: {propositoLabel(a.proposito_area)})
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Movimientos;
