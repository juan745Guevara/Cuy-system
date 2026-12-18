'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import { page as s } from '@/lib/ui';
import { clearDraft, loadDraft, saveDraft } from '@/lib/draftForm';
import CodigoAsignado from '@/components/CodigoAsignado';
import { hoyLocal, fechaCorta } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { descargarArchivo } from '@/lib/descargas';
import { FormModal, fieldFull, fieldLabel } from '@/components/FormModal';
import { Campo } from '@/components/Campo';
import { BarraFiltros } from '@/components/BarraFiltros';
import { useFiltros, useRetardado } from '@/lib/useFiltros';

import { campoDelError, limpiarCampos, marcarCampo } from '@/lib/campoConError';
import { confirmar } from '@/components/Confirmaciones';
import { SoloSi } from '@/components/SoloSi';
import { usePuede } from '@/components/SoloSi';
const DRAFT_KEY = 'draft:animales';

const emptyForm = () => ({
  sexo: 'H',
  id_raza: '',
  id_categoria: '',
  id_recinto: '',
  fecha_nacimiento: '',
  particularidad: '',
});

/**
 * UI Entrega 1 — ficha de animal
 * Registrar, actualizar, buscar y list/filtrar animales
 */
const FILTROS = {
  q: '',
  sexo: '',
  estado: 'activo',
  idCategoria: '',
  idRaza: '',
  idArea: '',
  idJaula: '',
};

const Animales = () => {
  const p = usePuede();
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const { filtros, poner, setFiltros, limpiar, activos } = useFiltros(FILTROS, 'animales');
  const { q, sexo, estado, idCategoria, idRaza, idArea, idJaula } = filtros;
  // El orden no es un filtro: «Limpiar filtros» no lo cambia.
  const [sort, setSort] = useState('codigo');
  // La lista se recarga sola al cambiar un filtro; el código espera a que se deje de escribir.
  const qRetardado = useRetardado(q);
  const [areas, setAreas] = useState([]);
  const [razas, setRazas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [jaulas, setJaulas] = useState([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [altas, setAltas] = useState(0);
  const [detalle, setDetalle] = useState(null);
  const [partTexto, setPartTexto] = useState('');
  const [bajaModal, setBajaModal] = useState(null);
  const [bajaFecha, setBajaFecha] = useState(hoyLocal());
  const [bajaMotivo, setBajaMotivo] = useState('');
  const formAlta = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState(() => ({ ...emptyForm(), ...loadDraft(DRAFT_KEY) }));

  const buildParams = useCallback(() => {
    const params: Record<string, string | number> = {};
    params.estado = estado || 'todos';
    if (qRetardado.trim()) params.q = qRetardado.trim();
    if (sexo) params.sexo = sexo;
    if (idCategoria) params.id_categoria = idCategoria;
    if (idRaza) params.id_raza = idRaza;
    if (idArea) params.id_area = idArea;
    if (idJaula) params.id_recinto = idJaula;
    if (sort) params.sort = sort;
    return params;
  }, [estado, qRetardado, sexo, idCategoria, idRaza, idArea, idJaula, sort]);

  const load = useCallback(async () => {
    setError('');
    try {
      const params = buildParams();
      const { data } = await api.get('/animals', { params });
      const rows = Array.isArray(data.data || data) ? [...(data.data || data)] : [];
      if (params.sort === 'fecha_nacimiento') {
        rows.sort((a, b) =>
          String(a.fecha_nacimiento || '').localeCompare(String(b.fecha_nacimiento || ''))
        );
      } else if (params.sort === 'ubicacion') {
        rows.sort((a, b) =>
          `${a.area || ''}/${a.jaula || ''}`.localeCompare(`${b.area || ''}/${b.jaula || ''}`)
        );
      } else {
        rows.sort((a, b) => String(a.codigo || '').localeCompare(String(b.codigo || '')));
      }
      setItems(rows);
      setTotal(data.total ?? rows.length);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar animales'));
    }
  }, [buildParams]);

  const loadCatalogs = useCallback(async () => {
    try {
      const [r, c, j, a] = await Promise.all([
        api.get('/cuyes/catalogs/breeds'),
        api.get('/cuyes/catalogs/categories'),
        api.get('/recintos'),
        api.get('/areas'),
      ]);
      setRazas(r.data);
      setCategorias(c.data);
      setJaulas(j.data);
      setAreas(a.data);
    } catch {
      /* catálogos opcionales al inicio */
    }
  }, []);

  useEffect(() => {
    load();
    loadCatalogs();
  }, [load, loadCatalogs]);

  useEffect(() => {
    saveDraft(DRAFT_KEY, form);
  }, [form]);

  const buscarCodigo = async () => {
    if (!q.trim()) return load();
    setError('');
    setDetalle(null);
    try {
      const { data } = await api.get(`/animals/search/${encodeURIComponent(q.trim())}`);
      setItems([data]);
      setTotal(1);
      setDetalle(data);
    } catch (err) {
      setError(mensajeDeError(err, 'No encontrado'));
      setItems([]);
      setTotal(0);
    }
  };

  const registrar = async (e, confirmarCapacidad = false) => {
    e?.preventDefault?.();
    const formEl = (e?.currentTarget as HTMLFormElement) || formAlta.current;
    limpiarCampos(formEl);
    setError('');
    setOk('');
    try {
      // El código no se escribe: el sistema asigna el siguiente UM/UH al guardar.
      const body: Record<string, unknown> = {
        sexo: form.sexo,
        id_raza: form.id_raza || null,
        id_categoria: form.id_categoria || null,
        id_recinto: form.id_recinto || null,
        fecha_nacimiento: form.fecha_nacimiento || null,
        particularidad: form.particularidad || null,
        confirmar_capacidad: confirmarCapacidad,
      };
      const { data } = await api.post('/animals', body);
      setOk(`Animal ${data.codigo} registrado`);
      setAltas((n) => n + 1);
      setShowForm(false);
      clearDraft(DRAFT_KEY);
      setForm(emptyForm());
      load();
    } catch (err) {
      const data = err.response?.data;
      // La jaula está llena: el backend pide confirmación antes de superar su capacidad.
      if (err.response?.status === 409 && data?.requiere_confirmacion === 'capacidad' && !confirmarCapacidad) {
        const si = await confirmar({
          titulo: 'La jaula está llena',
          mensaje: `Tiene ${data.ocupacion_actual} de ${data.capacidad_maxima} animales. ¿Registrar el animal de todos modos?`,
          aceptar: 'Registrar de todos modos',
        });
        if (si) return registrar(null, true);
        marcarCampo(formEl, 'id_recinto');
        setError('No se registró: elija otra jaula o confirme que supera la capacidad.');
        return;
      }
      marcarCampo(formEl, campoDelError(err));
      if (err.response?.status === 409 && data?.animal) {
        setError(
          `${data.error || 'Código en conflicto'}. Animal existente: ${data.animal.codigo || ''} (${data.animal.estado || ''})`
        );
      } else {
        setError(data?.error || 'No se pudo registrar');
      }
    }
  };

  const confirmarBaja = async () => {
    if (!bajaModal) return;
    setError('');
    try {
      await api.patch(`/animals/${bajaModal.id}`, {
        estado: bajaModal.estado,
        fecha_baja: bajaFecha,
        motivo_baja: bajaMotivo || (bajaModal.estado === 'descarte' ? 'Descarte' : 'Baja operativa'),
      });
      setOk('Estado actualizado (historial conservado)');
      setBajaModal(null);
      setBajaMotivo('');
      load();
      if (detalle?.id === bajaModal.id) setDetalle(null);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo actualizar'));
    }
  };

  const agregarParticularidad = async () => {
    if (!detalle?.id || !partTexto.trim()) return;
    setError('');
    try {
      await api.patch(`/animals/${detalle.id}`, { particularidad: partTexto.trim() });
      setOk('Particularidad registrada');
      setPartTexto('');
      const { data } = await api.get(`/animals/search/${encodeURIComponent(detalle.codigo)}`);
      setDetalle(data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo guardar particularidad'));
    }
  };

  const exportar = async () => {
    setError('');
    const params = buildParams();
    try {
      await descargarArchivo('/cuyes/reports/animals', 'animales-filtrados.xlsx', params);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo exportar'));
    }
  };

  const jaulasFiltradas = idArea
    ? jaulas.filter((j) => String(j.id_area) === String(idArea))
    : jaulas;

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Animales</h1>
      <p style={s.sub}>Registro, búsqueda y listado de la granja activa</p>

      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <div style={s.row}>
        {p('animales_registrar') && (
          <button type="button" style={s.btn} onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Cerrar formulario' : '+ Registrar animal'}
          </button>
        )}
        {p('reportes_exportar') && (
          <button type="button" style={s.btnGhost} onClick={exportar}>
            Exportar filtrados
          </button>
        )}
      </div>

      <BarraFiltros activos={activos} onLimpiar={limpiar} resultados={total}>
        <input
          type="search"
          style={s.input}
          aria-label="Buscar por código"
          title="Enter abre la ficha del animal"
          placeholder="Buscar por código…"
          value={q}
          onChange={(e) => poner('q', e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && buscarCodigo()}
        />
        <select style={s.select} aria-label="Filtrar por sexo" value={sexo} onChange={(e) => poner('sexo', e.target.value)}>
          <option value="">Sexo: todos</option>
          <option value="H">Hembra</option>
          <option value="M">Macho</option>
        </select>
        <select style={s.select} aria-label="Filtrar por estado" value={estado} onChange={(e) => poner('estado', e.target.value)}>
          <option value="activo">Activos</option>
          <option value="baja_muerte">Baja muerte</option>
          <option value="baja_venta">Baja venta</option>
          <option value="descarte">Descarte</option>
          <option value="">Todos</option>
        </select>
        <select style={s.select} aria-label="Filtrar por raza" value={idRaza} onChange={(e) => poner('idRaza', e.target.value)}>
          <option value="">Raza: todas</option>
          {razas.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nombre}
            </option>
          ))}
        </select>
        <select
          style={s.select}
          aria-label="Filtrar por categoría"
          value={idCategoria}
          onChange={(e) => poner('idCategoria', e.target.value)}
        >
          <option value="">Categoría: todas</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <select style={s.select} aria-label="Filtrar por área" value={idArea}
          onChange={(e) => setFiltros((f) => ({ ...f, idArea: e.target.value, idJaula: '' }))}
        >
          <option value="">Área: todas</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
            </option>
          ))}
        </select>
        <select style={s.select} aria-label="Filtrar por jaula" value={idJaula} onChange={(e) => poner('idJaula', e.target.value)}>
          <option value="">Jaula: todas</option>
          {jaulasFiltradas.map((j) => (
            <option key={j.id} value={j.id}>
              {j.area ? `${j.area} / ` : ''}
              {j.codigo}
            </option>
          ))}
        </select>
        <select style={s.select} aria-label="Ordenar por" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="codigo">Orden: código</option>
          <option value="fecha_nacimiento">Orden: nacimiento</option>
          <option value="ubicacion">Orden: ubicación</option>
        </select>
      </BarraFiltros>

      {showForm && (
        <SoloSi permiso="animales_registrar">
          <form ref={formAlta} onSubmit={(e) => registrar(e)} style={s.card}>
            <h3 style={{ marginTop: 0 }}>Nuevo animal</h3>
            <div style={s.rowCampos}>
              <Campo etiqueta="Sexo" obligatorio ancho={120}>
                <select
                  style={s.select}
                  required
                  name="sexo"
                  value={form.sexo}
                  onChange={(e) => setForm({ ...form, sexo: e.target.value })}
                >
                  <option value="H">Hembra</option>
                  <option value="M">Macho</option>
                </select>
              </Campo>
              <CodigoAsignado sexo={form.sexo === 'M' ? 'M' : 'H'} version={altas} />
              <Campo etiqueta="Raza">
                <select
                  style={s.select}
                  name="id_raza"
                  value={form.id_raza}
                  onChange={(e) => setForm({ ...form, id_raza: e.target.value })}
                >
                  <option value="">Sin raza</option>
                  {razas.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Categoría">
                <select
                  style={s.select}
                  name="id_categoria"
                  value={form.id_categoria}
                  onChange={(e) => setForm({ ...form, id_categoria: e.target.value })}
                >
                  <option value="">Sin categoría</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Jaula">
                <select
                  style={s.select}
                  name="id_recinto"
                  value={form.id_recinto}
                  onChange={(e) => setForm({ ...form, id_recinto: e.target.value })}
                >
                  <option value="">Sin jaula</option>
                  {jaulas.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.area ? `${j.area} / ` : ''}
                      {j.codigo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Fecha de nacimiento">
                <input
                  style={s.input}
                  type="date"
                  name="fecha_nacimiento"
                  value={form.fecha_nacimiento}
                  onChange={(e) => setForm({ ...form, fecha_nacimiento: e.target.value })}
                />
              </Campo>
              <Campo etiqueta="Particularidad" ancho={220}>
                <input
                  style={s.input}
                  placeholder="Ej. mancha blanca en la frente"
                  name="particularidad"
                  value={form.particularidad}
                  onChange={(e) => setForm({ ...form, particularidad: e.target.value })}
                />
              </Campo>
              <button type="submit" style={s.btn}>
                Guardar
              </button>
            </div>
          </form>
        </SoloSi>
      )}

      {detalle && (
        <div style={s.card}>
          <h3 style={{ marginTop: 0 }}>Ficha de {detalle.codigo}</h3>
          <p style={s.sub}>
            {detalle.sexo} · {detalle.raza || '—'} · {detalle.categoria || '—'} ·{' '}
            {detalle.area || '—'} / {detalle.jaula || '—'} · {detalle.estado}
          </p>
          {detalle.historial && (
            <ul>
              {(detalle.historial || []).map((h, i) => (
                <li key={i}>
                  [{h.tipo}] {h.fecha}: {h.detalle}
                </li>
              ))}
            </ul>
          )}
          {(detalle.tratamientos || []).length > 0 && (
            <div>
              <h4>Tratamientos</h4>
              <ul>
                {detalle.tratamientos.map((t) => (
                  <li key={t.id}>
                    {t.tipo} · {t.producto} · {t.estado} · {fechaCorta(t.fecha_inicio)} →{' '}
                    {fechaCorta(t.fecha_termino) || '—'}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {detalle.estado === 'activo' && (
            <div style={s.rowCampos}>
              <Campo etiqueta="Nueva particularidad" ancho={260}>
                <input
                  style={s.input}
                  placeholder="Ej. cojea de la pata trasera"
                  value={partTexto}
                  onChange={(e) => setPartTexto(e.target.value)}
                />
              </Campo>
              {p('animales_registrar') && (
                <button type="button" style={s.btnGhost} onClick={agregarParticularidad}>
                  Agregar particularidad
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {bajaModal && (
        <FormModal
          title={`${bajaModal.estado === 'descarte' ? 'Descartar' : 'Registrar muerte de'} ${bajaModal.codigo}`}
          subtitle="El animal sale del inventario activo; su historial se conserva."
          onClose={() => setBajaModal(null)}
          onSubmit={(e) => {
            e.preventDefault();
            confirmarBaja();
          }}
          error={error}
          submitLabel={bajaModal.estado === 'descarte' ? 'Descartar' : 'Registrar muerte'}
          danger
        >
          <label style={{ display: 'block', marginBottom: '0.85rem' }}>
            <span style={fieldLabel}>Fecha</span>
            <input
              style={fieldFull}
              type="date"
              required
              max={hoyLocal()}
              value={bajaFecha}
              onChange={(e) => setBajaFecha(e.target.value)}
            />
          </label>
          <label style={{ display: 'block' }}>
            <span style={fieldLabel}>
              Motivo <span style={{ fontWeight: 500 }}>(opcional)</span>
            </span>
            <input
              style={fieldFull}
              placeholder={bajaModal.estado === 'descarte' ? 'Descarte' : 'Baja operativa'}
              value={bajaMotivo}
              onChange={(e) => setBajaMotivo(e.target.value)}
            />
          </label>
        </FormModal>
      )}

      <div style={s.tableScroll}><table style={s.table}>
        <thead>
          <tr>
            <th style={s.th}>Código</th>
            <th style={s.th}>Sexo</th>
            <th style={s.th}>Raza</th>
            <th style={s.th}>Categoría</th>
            <th style={s.th}>Área / Jaula</th>
            <th style={s.th}>Estado</th>
            <th style={s.th}>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={7} style={{ ...s.td, textAlign: 'center', color: '#666' }}>
                Ningún animal coincide con los filtros.{' '}
                {activos > 0 && (
                  <button type="button" style={s.btnGhost} onClick={limpiar}>
                    Limpiar filtros
                  </button>
                )}
              </td>
            </tr>
          ) : (
            items.map((a) => (
              <tr key={a.id}>
                <td style={s.td}>{a.codigo}</td>
                <td style={s.td}>{a.sexo}</td>
                <td style={s.td}>{a.raza || '—'}</td>
                <td style={s.td}>{a.categoria || '—'}</td>
                <td style={s.td}>
                  {a.area || '—'} / {a.jaula || '—'}
                </td>
                <td style={s.td}>{a.estado}</td>
                <td style={s.td}>
                  {a.estado === 'activo' && (
                    <>
                      {p('animales_registrar') && (
                        <button
                          type="button"
                          style={{ ...s.btnDanger, marginRight: 6 }}
                          onClick={() => {
                            setError('');
                            setBajaModal({ id: a.id, codigo: a.codigo, estado: 'descarte' });
                            setBajaFecha(hoyLocal());
                            setBajaMotivo('Descarte');
                          }}
                        >
                          Descarte
                        </button>
                      )}
                      {p('animales_registrar') && (
                        <button
                          type="button"
                          style={{ ...s.btnGhost, marginRight: 6 }}
                          onClick={() => {
                            setError('');
                            setBajaModal({ id: a.id, codigo: a.codigo, estado: 'baja_muerte' });
                            setBajaFecha(hoyLocal());
                            setBajaMotivo('');
                          }}
                        >
                          Baja
                        </button>
                      )}
                      <button
                        type="button"
                        style={s.btnGhost}
                        onClick={async () => {
                          try {
                            const { data } = await api.get(`/animals/search/${encodeURIComponent(a.codigo)}`
                            );
                            setDetalle(data);
                          } catch (err) {
                            setError(mensajeDeError(err, 'No se pudo cargar ficha'));
                          }
                        }}
                      >
                        Ficha
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table></div>
    </div>
  );
};

export default Animales;

