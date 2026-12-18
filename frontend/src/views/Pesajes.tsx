'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { listarAnimales } from '@/lib/animales';
import SelectorAnimal from '@/components/SelectorAnimal';
import { clearDraft, loadDraft, saveDraft } from '@/lib/draftForm';
import { hoyLocal, fechaCorta } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { Campo } from '@/components/Campo';
import { BarraFiltros, FiltroFechas } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { enRango } from '@/lib/filtros';

import { SoloSi } from '@/components/SoloSi';
const DRAFT_KEY = 'draft:pesajes';

const emptyForm = () => ({
  id_animal: '',
  fecha: hoyLocal(),
  peso_gramos: '',
  id_recinto: '',
});

/** Pesaje individual y por lote · evolución del peso · rangos por especie */
const FILTROS = { desde: '', hasta: '' };

const Pesajes = () => {
  const [tab, setTab] = useState('individual');
  const [animales, setAnimales] = useState([]);
  const [jaulas, setJaulas] = useState([]);
  const [historialTodo, setHistorial] = useState([]);
  const [promedioTodo, setPromedio] = useState([]);
  // El rango de fechas acota el gráfico y las tablas de la evolución.
  const flt = useFiltros(FILTROS, 'pesajes');
  const historial = historialTodo.filter((h) => enRango(h.fecha, flt.filtros.desde, flt.filtros.hasta));
  const promedio = promedioTodo.filter((p) => enRango(p.fecha, flt.filtros.desde, flt.filtros.hasta));
  const [rangos, setRangos] = useState(null);
  const [loteAnimales, setLoteAnimales] = useState([]);
  const [pesosLote, setPesosLote] = useState({});
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [form, setForm] = useState(() => ({ ...emptyForm(), ...loadDraft(DRAFT_KEY) }));

  const load = useCallback(async () => {
    try {
      const [a, j, r] = await Promise.all([
        listarAnimales(),
        api.get('/recintos'),
        api.get('/weighings/ranges').catch(() => ({ data: null })),
      ]);
      setAnimales(a);
      setJaulas(j.data);
      setRangos(r.data);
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

  const registrar = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      await api.post('/weighings', {
        id_animal: Number(form.id_animal),
        fecha: form.fecha,
        peso_gramos: Number(form.peso_gramos),
        confirmar_fuera_rango: confirmar,
      });
      setOk('Peso registrado');
      setConfirmar(false);
      clearDraft(DRAFT_KEY);
      setForm(emptyForm());
    } catch (err) {
      const d = err.response?.data;
      if (err.response?.status === 409) {
        setError(`${d.error}. Confirme si el valor es correcto.`);
        setConfirmar(true);
      } else {
        setError(d?.error || 'No se pudo registrar');
      }
    }
  };

  const cargarJaula = async () => {
    if (!form.id_recinto) return;
    try {
      const { data } = await api.get(`/recintos/${form.id_recinto}/animals`);
      setLoteAnimales(data);
      setPesosLote({});
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar la jaula'));
    }
  };

  const guardarLote = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    const pesajes = Object.entries(pesosLote)
      .filter(([, w]) => w !== '' && w != null)
      .map(([id, w]) => ({ id_animal: Number(id), peso_gramos: Number(w) }));
    try {
      const { data } = await api.post('/weighings/batch', {
        fecha: form.fecha,
        pesajes,
        confirmar_fuera_rango: confirmar,
      });
      setOk(`Registrados: ${data.registrados}`);
      setConfirmar(false);
      setPesosLote({});
    } catch (err) {
      const d = err.response?.data;
      if (err.response?.status === 409) {
        setError(`${d.error}. Confirme y reintente.`);
        setConfirmar(true);
      } else {
        setError(d?.error || 'No se pudo guardar el lote');
      }
    }
  };

  const verEvolucion = async () => {
    if (!form.id_animal) return;
    try {
      const { data } = await api.get(`/weighings/animal/${form.id_animal}`);
      setHistorial(data);
      setPromedio([]);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar evolución'));
    }
  };

  const verPromedio = async () => {
    if (!form.id_recinto) return;
    try {
      const { data } = await api.get('/weighings/average', {
        params: { id_recinto: form.id_recinto },
      });
      setPromedio(data);
      setHistorial([]);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar promedio'));
    }
  };

  const maxPeso = Math.max(
    ...historial.map((h) => Number(h.peso_gramos) || 0),
    ...promedio.map((p) => Number(p.promedio) || 0),
    1
  );

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Pesajes</h1>
      <p style={s.sub}>Registro individual, por lote y evolución (gramos)</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <div style={s.row}>
        {['individual', 'lote', 'evolucion'].map((t) => (
          <button
            key={t}
            type="button"
            style={tab === t ? s.btn : s.btnGhost}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'individual' && (
        <SoloSi permiso="pesajes_registrar" aviso="Su rol solo permite consultar esta información.">
          <form onSubmit={registrar} style={{ ...s.cardRow, alignItems: 'flex-end' }}>
            {rangos?.especie && (
              <p style={{ ...s.sub, width: '100%', marginBottom: 0 }}>
                Unidad: gramos · especie {rangos.especie.min}-{rangos.especie.max} g
              </p>
            )}
            <Campo etiqueta="Fecha" obligatorio ancho={150}>
              <input
                style={s.input}
                type="date"
                required
                value={form.fecha}
                onChange={(e) => setForm({ ...form, fecha: e.target.value })}
              />
            </Campo>
            <Campo etiqueta="Animal" obligatorio>
              <SelectorAnimal
                animales={animales}
                required
                placeholder="Elija un animal"
                etiqueta={null}
                value={form.id_animal}
                onChange={(v) => setForm({ ...form, id_animal: v })}
              />
            </Campo>
            <Campo etiqueta="Peso (g)" obligatorio ancho={120}>
              <input
                style={s.input}
                type="number"
                min="1"
                step="0.1"
                required
                placeholder="Ej. 850"
                value={form.peso_gramos}
                onChange={(e) => setForm({ ...form, peso_gramos: e.target.value })}
              />
            </Campo>
            <button type="submit" style={s.btn}>
              Registrar
            </button>
          </form>
        </SoloSi>
      )}

      {tab === 'lote' && (
        <SoloSi permiso="pesajes_registrar">
          <form onSubmit={guardarLote} style={s.card}>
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
              <Campo etiqueta="Jaula">
                <select
                  style={s.select}
                  value={form.id_recinto}
                  onChange={(e) => setForm({ ...form, id_recinto: e.target.value })}
                >
                  <option value="">Elija una jaula</option>
                  {jaulas.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.area} · {j.codigo}
                    </option>
                  ))}
                </select>
              </Campo>
              <button type="button" style={s.btnGhost} onClick={cargarJaula}>
                Listar animales
              </button>
              <button type="submit" style={s.btn}>
                Guardar pesos
              </button>
            </div>
            <div style={s.tableScroll}><table style={s.table}>
              <thead>
                <tr>
                  <th style={s.th}>Código</th>
                  <th style={s.th}>Peso (g)</th>
                </tr>
              </thead>
              <tbody>
                {loteAnimales.map((a) => (
                  <tr key={a.id}>
                    <td style={s.td}>{a.codigo}</td>
                    <td style={s.td}>
                      <input
                        style={s.input}
                        type="number"
                        min="1"
                        step="0.1"
                        aria-label={`Peso de ${a.codigo} (g)`}
                        value={pesosLote[a.id] || ''}
                        onChange={(e) =>
                          setPesosLote({ ...pesosLote, [a.id]: e.target.value })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </form>
        </SoloSi>
      )}

      {tab === 'evolucion' && (
        <div style={s.card}>
          <div style={s.row}>
            <SelectorAnimal
              animales={animales}
              placeholder="Animal"
              value={form.id_animal}
              onChange={(v) => setForm({ ...form, id_animal: v })}
            />
            <button type="button" style={s.btn} onClick={verEvolucion}>
              Ver evolución
            </button>
            <select
              style={s.select}
              aria-label="Jaula para el promedio del grupo"
              value={form.id_recinto}
              onChange={(e) => setForm({ ...form, id_recinto: e.target.value })}
            >
              <option value="">Jaula (promedio)</option>
              {jaulas.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.area} · {j.codigo}
                </option>
              ))}
            </select>
            <button type="button" style={s.btnGhost} onClick={verPromedio}>
              Promedio grupo
            </button>
          </div>
          {(historialTodo.length > 0 || promedioTodo.length > 0) && (
            <BarraFiltros
              activos={flt.activos}
              onLimpiar={flt.limpiar}
              resultados={historialTodo.length ? historial.length : promedio.length}
            >
              <FiltroFechas desde={flt.filtros.desde} hasta={flt.filtros.hasta} onCambio={flt.poner} />
            </BarraFiltros>
          )}
          {(historial.length > 0 || promedio.length > 0) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                gap: 6,
                height: 120,
                margin: '1rem 0',
              }}
            >
              {(historial.length ? historial : promedio).map((h, i) => (
                <div
                  key={h.id || `${h.fecha}-${i}`}
                  title={`${h.fecha}: ${h.peso_gramos ?? h.promedio}g`}
                  style={{
                    width: 18,
                    height: `${(Number(h.peso_gramos ?? h.promedio) / maxPeso) * 100}%`,
                    background: theme.maroon,
                    minHeight: 4,
                  }}
                />
              ))}
            </div>
          )}
          {historial.length > 0 && (
            <div style={s.tableScroll}><table style={s.table}>
              <thead>
                <tr>
                  <th style={s.th}>Fecha</th>
                  <th style={s.th}>Peso (g)</th>
                  <th style={s.th}>Ganancia</th>
                </tr>
              </thead>
              <tbody>
                {historial.map((h) => (
                  <tr key={h.id}>
                    <td style={s.td}>{fechaCorta(h.fecha)}</td>
                    <td style={s.td}>{h.peso_gramos}</td>
                    <td style={s.td}>{h.ganancia_gramos ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
          {promedio.length > 0 && (
            <div style={s.tableScroll}><table style={s.table}>
              <thead>
                <tr>
                  <th style={s.th}>Fecha</th>
                  <th style={s.th}>Promedio (g)</th>
                  <th style={s.th}>N</th>
                </tr>
              </thead>
              <tbody>
                {promedio.map((p) => (
                  <tr key={p.fecha}>
                    <td style={s.td}>{fechaCorta(p.fecha)}</td>
                    <td style={s.td}>{p.promedio}</td>
                    <td style={s.td}>{p.n}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </div>
      )}
    </div>
  );
};

export default Pesajes;
