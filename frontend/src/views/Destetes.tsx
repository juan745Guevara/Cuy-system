'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api, { clearApiCache } from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { clearDraft, loadDraft, promedioPesos, saveDraft } from '@/lib/draftForm';
import { hoyLocal, fechaCorta } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { Campo } from '@/components/Campo';
import { BarraFiltros, FiltroFechas, FiltroTexto, SinResultados } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto, enRango } from '@/lib/filtros';

import { SoloSi } from '@/components/SoloSi';
const DRAFT_KEY = 'draft:destetes:v2';

const emptyForm = () => ({
  id_parto: '',
  fecha: hoyLocal(),
  // Destino y peso de cada cría, por id: { [id]: { destino, peso } }
  crias: {},
  id_recinto_m: '',
  id_recinto_h: '',
});

/** Texto del aviso cuando una jaula de destete no cumple las reglas de Movimientos. */
const textoAviso = (d) => {
  const jaulas = (d.jaulas || []).join(', ');
  if (d.requiere_confirmacion === 'capacidad') {
    return `La jaula ${jaulas} quedaría sobre su capacidad: tiene ${d.ocupacion_actual} de ${d.capacidad_maxima} y entrarían ${d.a_mover}.`;
  }
  return `${(d.animales || []).join(', ')} no corresponde${d.animales?.length > 1 ? 'n' : ''} al área de la jaula ${jaulas} por su sexo o categoría.`;
};

const etiquetaJaula = (j) =>
  `${j.area ? `${j.area} / ` : ''}${j.codigo} · ${j.ocupacion ?? 0}${j.capacidad_maxima != null ? `/${j.capacidad_maxima}` : ''}`;

const DESTINOS = [
  ['destetado', 'Destetada'],
  ['muerto', 'Murió'],
];

/** Destetes y separación de crías */
const FILTROS = { texto: '', desde: '', hasta: '' };

const Destetes = () => {
  const [lista, setLista] = useState([]);
  const flt = useFiltros(FILTROS, 'destetes');
  const fl = flt.filtros;
  const [partos, setPartos] = useState([]);
  const [jaulas, setJaulas] = useState([]);
  const [crias, setCrias] = useState(null);
  const [recarga, setRecarga] = useState(0);
  // Avisos de capacidad o área ya confirmados por el usuario para este envío.
  const [confirmado, setConfirmado] = useState<Record<string, boolean>>({});
  const [aviso, setAviso] = useState(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [form, setForm] = useState(() => ({ ...emptyForm(), ...loadDraft(DRAFT_KEY) }));

  const load = useCallback(async () => {
    try {
      const [d, p, j] = await Promise.all([
        api.get('/cuyes/weanings'),
        api.get('/cuyes/births'),
        api.get('/recintos'),
      ]);
      setLista(d.data);
      // Cada parto se desteta una sola vez, y sin crías vivas no hay nada que destetar.
      const destetados = new Set(d.data.map((x) => x.id_parto));
      const pendientes = p.data.filter(
        (x) => !destetados.has(x.id) && (x.vivos_m || 0) + (x.vivos_h || 0) > 0,
      );
      setPartos(pendientes);
      setForm((f) =>
        pendientes.some((x) => x.id === Number(f.id_parto)) ? f : { ...f, id_parto: '', crias: {} },
      );
      setJaulas(j.data);
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar destetes'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const idParto = form.id_parto;
  useEffect(() => {
    setCrias(null);
    if (!idParto) return undefined;
    let vigente = true;
    api
      .get(`/cuyes/weanings/births/${idParto}/pups`)
      .then((r) => vigente && setCrias(r.data))
      .catch((err) => {
        if (vigente) setError(mensajeDeError(err, 'No se pudieron cargar las crías'));
      });
    return () => {
      vigente = false;
    };
  }, [idParto, recarga]);

  useEffect(() => {
    setConfirmado({});
    setAviso(null);
  }, [form.id_parto, form.id_recinto_m, form.id_recinto_h, crias]);

  useEffect(() => {
    saveDraft(DRAFT_KEY, form);
  }, [form]);

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const setCria = (id, cambio) =>
    setForm((f) => ({ ...f, crias: { ...f.crias, [id]: { ...f.crias[id], ...cambio } } }));

  const marcarPendientes = () =>
    setForm((f) => ({
      ...f,
      crias: Object.fromEntries(
        crias.map((c) => [c.id, { ...f.crias[c.id], destino: f.crias[c.id]?.destino || 'destetado' }]),
      ),
    }));

  const con = (destino) => (crias || []).filter((c) => form.crias[c.id]?.destino === destino);
  const destetadas = con('destetado');
  const sinDestino = (crias || []).length - destetadas.length - con('muerto').length;
  const previewPromedio = promedioPesos(...destetadas.map((c) => form.crias[c.id].peso));

  const crear = async (e, confirmar = confirmado) => {
    e?.preventDefault();
    setAviso(null);
    setError('');
    setOk('');
    try {
      await api.post('/cuyes/weanings', {
        id_parto: Number(form.id_parto),
        fecha: form.fecha,
        crias: crias.map((c) => {
          const { destino, peso } = form.crias[c.id];
          return {
            id_animal: c.id,
            destino,
            peso: destino === 'destetado' && peso ? Number(peso) : null,
          };
        }),
        id_recinto_m: form.id_recinto_m ? Number(form.id_recinto_m) : null,
        id_recinto_h: form.id_recinto_h ? Number(form.id_recinto_h) : null,
        confirmar_capacidad: !!confirmar.capacidad,
        confirmar_area: !!confirmar.area,
      });
      setOk('Destete registrado');
      clearApiCache();
      clearDraft(DRAFT_KEY);
      setForm(emptyForm());
      load();
    } catch (err) {
      const data = err.response?.data;
      if (err.response?.status === 409 && data?.campo === 'id_parto') {
        setError(
          `Ese parto ya tiene un destete${
            data.destete_previo ? ` del ${data.destete_previo.fecha}` : ''
          }. Se actualizó la lista de partos pendientes.`,
        );
        clearApiCache();
        load();
        return;
      }
      if (err.response?.status === 409 && data?.requiere_confirmacion) {
        setConfirmado(confirmar);
        setAviso(data);
        return;
      }
      if (err.response?.status === 409 && data?.campo === 'crias') {
        setError('La camada cambió mientras la registrabas. Revisa el destino de cada cría.');
        clearApiCache();
        setRecarga((n) => n + 1);
        return;
      }
      setError(data?.error || 'No se pudo registrar');
    }
  };

  const visibles = lista.filter((x) => contieneTexto(fl.texto, x.hembra_codigo) && enRango(x.fecha, fl.desde, fl.hasta));

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Destetes</h1>
      <p style={s.sub}>Cierre de camada y paso a recría</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <SoloSi permiso="reproduccion_registrar" aviso="Su rol solo permite consultar esta información.">
        <form onSubmit={crear} style={s.card}>
          <div style={s.rowCampos}>
            <Campo etiqueta="Parto" obligatorio ancho={220}>
              <select
                style={s.select}
                required
                value={form.id_parto}
                onChange={(e) => setForm((f) => ({ ...f, id_parto: e.target.value, crias: {} }))}
              >
                <option value="">{partos.length ? 'Elija un parto' : 'No hay partos pendientes'}</option>
                {partos.map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.id} {p.hembra_codigo} ({fechaCorta(p.fecha)})
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Fecha del destete" obligatorio ancho={150}>
              <input
                style={s.input}
                type="date"
                required
                value={form.fecha}
                onChange={(e) => setField('fecha', e.target.value)}
              />
            </Campo>
          </div>

          {idParto && crias && (
            <fieldset style={{ border: 0, padding: 0, margin: '0 0 1.1rem', minWidth: 0 }}>
              <legend style={{ padding: 0, marginBottom: '0.6rem', fontWeight: 650 }}>
                Crías activas del parto: {crias.length}
              </legend>
              {crias.length === 0 && (
                <p style={{ margin: 0, color: theme.muted }}>
                  No queda ninguna cría activa. La camada se cerrará con 0 destetadas.
                </p>
              )}
              {crias.map((c) => {
                const { destino, peso = '' } = form.crias[c.id] || {};
                return (
                  <div
                    key={c.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.5rem 1.1rem',
                      alignItems: 'center',
                      minHeight: 58,
                      padding: '0.4rem 0',
                      borderBottom: `1px solid ${theme.creamDeep}`,
                    }}
                  >
                    <span style={{ flex: '1 1 200px' }}>
                      <strong>{c.codigo}</strong>{' '}
                      <span style={s.muted}>{c.sexo === 'H' ? 'Hembra' : 'Macho'}</span>
                    </span>
                    <span role="radiogroup" aria-label={`Destino de ${c.codigo}`}>
                      {DESTINOS.map(([valor, etiqueta]) => (
                        <label key={valor} style={{ marginRight: '1rem', cursor: 'pointer' }}>
                          <input
                            type="radio"
                            name={`destino-${c.id}`}
                            required
                            checked={destino === valor}
                            onChange={() => setCria(c.id, { destino: valor })}
                          />{' '}
                          {etiqueta}
                        </label>
                      ))}
                    </span>
                    <input
                      style={{ ...s.input, width: 160, visibility: destino === 'destetado' ? 'visible' : 'hidden' }}
                      type="number"
                      step="0.01"
                      min="20"
                      max="3000"
                      disabled={destino !== 'destetado'}
                      placeholder="Peso (g)"
                      aria-label={`Peso de ${c.codigo} en gramos`}
                      value={peso}
                      onChange={(e) => setCria(c.id, { peso: e.target.value })}
                    />
                  </div>
                );
              })}
              {sinDestino > 0 && (
                <div style={{ ...s.row, margin: '0.8rem 0 0' }}>
                  <span style={{ color: theme.warning }}>
                    {sinDestino === 1 ? 'Falta 1 cría' : `Faltan ${sinDestino} crías`} por marcar
                  </span>
                  <button type="button" style={s.btnGhost} onClick={marcarPendientes}>
                    Marcar las que faltan como destetadas
                  </button>
                </div>
              )}
            </fieldset>
          )}
          <div style={s.rowCampos}>
            <Campo etiqueta="Jaula de los machos" ancho={200}>
              <select
                style={s.select}
                value={form.id_recinto_m}
                onChange={(e) => setField('id_recinto_m', e.target.value)}
              >
                <option value="">Sin jaula</option>
                {jaulas.map((j) => (
                  <option key={j.id} value={j.id}>
                    {etiquetaJaula(j)}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Jaula de las hembras" ancho={200}>
              <select
                style={s.select}
                value={form.id_recinto_h}
                onChange={(e) => setField('id_recinto_h', e.target.value)}
              >
                <option value="">Sin jaula</option>
                {jaulas.map((j) => (
                  <option key={`h-${j.id}`} value={j.id}>
                    {etiquetaJaula(j)}
                  </option>
                ))}
              </select>
            </Campo>
            {previewPromedio != null && (
              <span style={{ color: theme.maroonDeep, fontWeight: 650 }}>
                Promedio al destete: {previewPromedio} g
              </span>
            )}
            <button
              type="submit"
              style={{ ...s.btn, opacity: !crias || sinDestino ? 0.5 : 1 }}
              disabled={!crias || sinDestino > 0}
            >
              Registrar destete
            </button>
          </div>
          {aviso && (
            <div role="alert" style={{ ...s.error, background: theme.okBg, color: theme.ink }}>
              <p style={{ margin: '0 0 0.6rem' }}>{textoAviso(aviso)}</p>
              <div style={{ ...s.row, marginBottom: 0 }}>
                <button
                  type="button"
                  style={s.btn}
                  onClick={() => crear(null, { ...confirmado, [aviso.requiere_confirmacion]: true })}
                >
                  Confirmar y registrar
                </button>
                <button type="button" style={s.btnGhost} onClick={() => setAviso(null)}>
                  Elegir otra jaula
                </button>
              </div>
            </div>
          )}
        </form>
      </SoloSi>

      <BarraFiltros activos={flt.activos} onLimpiar={flt.limpiar} resultados={visibles.length}>
        <FiltroTexto etiqueta="Buscar madre" placeholder="Buscar madre…" valor={fl.texto} onCambio={(v) => flt.poner('texto', v)} />
        <FiltroFechas desde={fl.desde} hasta={fl.hasta} onCambio={flt.poner} />
      </BarraFiltros>
      <div style={s.tableScroll}><table style={s.table}>
        <thead>
          <tr>
            <th style={s.th}>Fecha</th>
            <th style={s.th}>Hembra</th>
            <th style={s.th}>Parto</th>
            <th style={s.th}>Dest. M/H</th>
            <th style={s.th}>Muertos</th>
            <th style={s.th}>Promedio</th>
          </tr>
        </thead>
        <tbody>
          {visibles.map((d) => {
            const prom = d.peso_promedio_destete;
            return (
              <tr key={d.id}>
                <td style={s.td}>{fechaCorta(d.fecha)}</td>
                <td style={s.td}>{d.hembra_codigo}</td>
                <td style={s.td}>{fechaCorta(d.fecha_parto)}</td>
                <td style={s.td}>
                  {d.destetados_m}/{d.destetados_h}
                </td>
                <td style={s.td}>{d.muertos}</td>
                <td style={s.td}>{prom != null ? `${prom} g` : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      {visibles.length === 0 && <SinResultados activos={flt.activos} onLimpiar={flt.limpiar} vacio="Todavía no hay destetes." />}
    </div>
  );
};

export default Destetes;
