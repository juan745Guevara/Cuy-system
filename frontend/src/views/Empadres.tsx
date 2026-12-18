'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { listarAnimales, type AnimalListado } from '@/lib/animales';
import SelectorAnimal from '@/components/SelectorAnimal';
import { clearDraft, loadDraft, saveDraft } from '@/lib/draftForm';
import { hoyLocal, fechaCorta } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { usePermisos } from '../context/AuthContext';
import { Campo } from '@/components/Campo';
import { BarraFiltros } from '@/components/BarraFiltros';
import { confirmar as pedirConfirmacion } from '@/components/Confirmaciones';

const DRAFT_KEY = 'draft:empadres:wizard';

const emptyForm = () => ({
  id_macho: '',
  hembras: [] as number[],
  id_recinto: '',
  fecha: hoyLocal(),
  peso_antes: '',
  peso_despues: '',
  fecha_peso_despues: '',
  notas: '',
});

type Form = ReturnType<typeof emptyForm>;
type Jaula = { id: number; codigo: string; area?: string | null };
/** Lo que devuelve el backend al registrar el empadre. */
type Resultado = {
  id: number;
  fecha?: string;
  hembras?: number[];
  id_macho?: number | null;
};

const Empadres = () => {
  const registra = usePermisos()('ciclo.registrar');
  const [empadres, setEmpadres] = useState([]);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hembras, setHembras] = useState<AnimalListado[]>([]);
  const [machos, setMachos] = useState<AnimalListado[]>([]);
  const [jaulas, setJaulas] = useState<Jaula[]>([]);
  const [filtroJaula, setFiltroJaula] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [form, setForm] = useState<Form>(() => ({ ...emptyForm(), ...loadDraft(DRAFT_KEY) }));
  const [result, setResult] = useState<Resultado | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (!registra) {
        const { data } = await api.get('/cuyes/breedings');
        setEmpadres(data);
        return;
      }
      const [h, m, j] = await Promise.all([
        listarAnimales({ sexo: 'H' }),
        listarAnimales({ sexo: 'M' }),
        api.get('/recintos'),
      ]);
      setHembras(h);
      setMachos(m);
      setJaulas(j.data);
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar datos'));
    } finally {
      setLoading(false);
    }
  }, [registra]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    saveDraft(DRAFT_KEY, form);
  }, [form]);

  const hembrasVisibles = useMemo(() => {
    if (!filtroJaula) return hembras;
    return hembras.filter((a) => String(a.id_recinto) === String(filtroJaula));
  }, [hembras, filtroJaula]);

  const toggleHembra = (id: number) => {
    setForm((f) => ({
      ...f,
      hembras: f.hembras.includes(id) ? f.hembras.filter((x: number) => x !== id) : [...f.hembras, id],
    }));
  };

  const validarPaso1 = () => {
    setError('');
    if (!form.fecha) return 'Debe indicar fecha de empadre';
    const hoy = hoyLocal();
    if (form.fecha > hoy) return 'La fecha de empadre no puede ser futura';
    if (form.hembras.length === 0) return 'Debe seleccionar al menos una hembra';
    return null;
  };

  const siguientePaso1 = () => {
    const v = validarPaso1();
    if (v) {
      setError(v);
      return;
    }
    setStep(2);
    setError('');
  };

  const confirmar = async (confirmarSinEdad = false) => {
    setError('');
    setOk('');
    setLoading(true);
    try {
      const { data } = await api.post('/cuyes/breedings', {
        confirmar_sin_edad: confirmarSinEdad,
        id_macho: form.id_macho ? Number(form.id_macho) : null,
        hembras: form.hembras,
        id_recinto: form.id_recinto ? Number(form.id_recinto) : null,
        fecha: form.fecha,
        peso_antes: form.peso_antes ? Number(form.peso_antes) : null,
        peso_despues: form.peso_despues ? Number(form.peso_despues) : null,
        fecha_peso_despues: form.peso_despues ? form.fecha_peso_despues || null : null,
        notas: form.notas || null,
      });
      setResult(data);
      clearDraft(DRAFT_KEY);
      setStep(3);
      setOk(`Empadre #${data.id} registrado`);
    } catch (err) {
      const d = err.response?.data;
      // Sin fecha de nacimiento no se puede comprobar la edad mínima: se confirma y queda en la auditoría (#61).
      if (d?.requiere_confirmacion === 'sin_edad' && !confirmarSinEdad) {
        setLoading(false);
        const si = await pedirConfirmacion({
          titulo: 'Edad sin registrar',
          mensaje:
            (d.animales?.length || 0) > 1
              ? `${d.animales.join(', ')} no tienen fecha de nacimiento. ¿Confirma que todos tienen al menos ${d.edad_minima_dias} días?`
              : `${d.animales?.[0] || 'El animal'} no tiene fecha de nacimiento. ¿Confirma que tiene al menos ${d.edad_minima_dias} días?`,
          aceptar: 'Sí, registrar el empadre',
        });
        if (si) return confirmar(true);
        return;
      }
      setError(mensajeDeError(err, 'No se pudo registrar empadre'));
    } finally {
      setLoading(false);
    }
  };

  const resetWizard = () => {
    setStep(1);
    setForm(emptyForm());
    setResult(null);
    setError('');
    setOk('');
  };

  const machoSel = machos.find((m) => String(m.id) === String(form.id_macho));
  const jaulaSel = jaulas.find((j) => String(j.id) === String(form.id_recinto));

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Empadres</h1>
      <p style={s.sub}>{registra ? 'Wizard de registro de empadre' : 'Empadres de la granja'}</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      {registra && (
        <>
          <div style={{ ...s.card, display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 'min(200px, 100%)' }}>
              <div style={{ fontWeight: 700, color: step >= 1 ? theme.maroonDeep : theme.muted }}>Paso 1: Selección</div>
              <div style={{ fontSize: '0.9rem', color: theme.muted }}>Reproductoras/reproductores + fechas</div>
            </div>
            <div style={{ flex: 1, minWidth: 'min(200px, 100%)' }}>
              <div style={{ fontWeight: 700, color: step >= 2 ? theme.maroonDeep : theme.muted }}>Paso 2: Confirmación</div>
              <div style={{ fontSize: '0.9rem', color: theme.muted }}>Revisar datos antes de registrar</div>
            </div>
            <div style={{ flex: 1, minWidth: 'min(200px, 100%)' }}>
              <div style={{ fontWeight: 700, color: step >= 3 ? theme.maroonDeep : theme.muted }}>Paso 3: Resultados</div>
              <div style={{ fontSize: '0.9rem', color: theme.muted }}>Resumen del registro</div>
            </div>
          </div>

          {step === 1 && (
            <div style={s.card}>
              <div style={s.rowCampos}>
                <Campo etiqueta="Fecha del empadre" obligatorio ancho={150}>
                  <input
                    style={s.input}
                    type="date"
                    required
                    max={hoyLocal()}
                    value={form.fecha}
                    onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                  />
                </Campo>
                <Campo etiqueta="Macho">
                  <SelectorAnimal
                    animales={machos}
                    placeholder="Sin macho"
                    etiqueta={null}
                    value={form.id_macho}
                    onChange={(v) => setForm({ ...form, id_macho: v })}
                  />
                </Campo>
                <Campo etiqueta="Jaula del empadre" ayuda="Al elegirla se marcan sus hembras." ancho={200}>
                  <select
                    style={s.select}
                    value={form.id_recinto}
                    onChange={async (e) => {
                      const id = e.target.value;
                      setForm((f) => ({ ...f, id_recinto: id }));
                      setFiltroJaula(id);
                      if (!id) return;
                      try {
                        const { data } = await api.get(`/cuyes/breedings/cage/${id}/females`);
                        setForm((f) => ({
                          ...f,
                          id_recinto: id,
                          hembras: data.map((h: { id: number }) => h.id),
                        }));
                      } catch {
                        /* keep manual selection */
                      }
                    }}
                  >
                    <option value="">Elija una jaula</option>
                    {jaulas.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.area ? `${j.area} / ` : ''}
                        {j.codigo}
                      </option>
                    ))}
                  </select>
                </Campo>
              </div>
              <p style={{ margin: '0 0 0.5rem' }}>
                Hembras ({form.hembras.length} seleccionadas):{' '}
                <span style={s.muted}>la preñez de cada una se registra después, en Reproductoras.</span>
              </p>
              <BarraFiltros activos={filtroJaula ? 1 : 0} onLimpiar={() => setFiltroJaula('')} resultados={hembrasVisibles.length}>
                <select
                  style={s.select}
                  aria-label="Mostrar hembras de la jaula"
                  value={filtroJaula}
                  onChange={(e) => setFiltroJaula(e.target.value)}
                >
                  <option value="">Hembras de todas las jaulas</option>
                  {jaulas.map((j) => (
                    <option key={j.id} value={j.id}>
                      Solo jaula {j.codigo}
                    </option>
                  ))}
                </select>
                {filtroJaula && String(filtroJaula) === String(form.id_recinto) && (
                  <span style={{ ...s.muted, padding: '0.66rem 0' }}>Se filtró por la jaula del empadre.</span>
                )}
              </BarraFiltros>
              <div style={s.row}>
                {hembrasVisibles.length === 0 && <span style={s.muted}>Ninguna hembra en esa jaula.</span>}
                {hembrasVisibles.map((a) => (
                  <label key={a.id} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={form.hembras.includes(a.id)}
                      onChange={() => toggleHembra(a.id)}
                    />
                    {a.codigo}
                    {a.jaula ? ` (${a.jaula})` : ''}
                  </label>
                ))}
              </div>
              <div style={s.rowCampos}>
                <Campo etiqueta="Peso del macho antes (g)" ayuda="Pasa a su historial con la fecha del empadre." ancho={180}>
                  <input
                    style={s.input}
                    type="number"
                    step="0.01"
                    placeholder="Ej. 1250"
                    value={form.peso_antes}
                    onChange={(e) => setForm({ ...form, peso_antes: e.target.value })}
                  />
                </Campo>
                <Campo etiqueta="Peso del macho después (g)" ancho={180}>
                  <input
                    style={s.input}
                    type="number"
                    step="0.01"
                    placeholder="Ej. 1180"
                    value={form.peso_despues}
                    onChange={(e) => setForm({ ...form, peso_despues: e.target.value })}
                  />
                </Campo>
                {form.peso_despues !== '' && (
                  <Campo etiqueta="Fecha del peso después" ancho={150}>
                    <input
                      style={s.input}
                      type="date"
                      min={form.fecha}
                      max={hoyLocal()}
                      value={form.fecha_peso_despues || hoyLocal()}
                      onChange={(e) => setForm({ ...form, fecha_peso_despues: e.target.value })}
                    />
                  </Campo>
                )}
                <Campo etiqueta="Notas" ancho={200}>
                  <input
                    style={s.input}
                    placeholder="Opcional"
                    value={form.notas}
                    onChange={(e) => setForm({ ...form, notas: e.target.value })}
                  />
                </Campo>
              </div>
              <div style={{ display: 'flex', gap: '0.7rem' }}>
                <button type="button" style={s.btn} onClick={siguientePaso1} disabled={loading}>
                  Siguiente
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={s.card}>
              <h3 style={{ marginTop: 0 }}>Confirmación de datos de empadre</h3>
              <div style={{ marginBottom: '0.75rem' }}>
                <strong>Fecha:</strong> {form.fecha}
              </div>
              <div style={{ marginBottom: '0.75rem' }}>
                <strong>Macho:</strong> {machoSel ? machoSel.codigo : 'Sin especificar'}
              </div>
              <div style={{ marginBottom: '0.75rem' }}>
                <strong>Jaula:</strong> {jaulaSel ? (jaulaSel.area ? `${jaulaSel.area} / ` : '') + jaulaSel.codigo : 'Sin especificar'}
              </div>
              <div style={{ marginBottom: '0.75rem' }}>
                <strong>Hembras seleccionadas ({form.hembras.length}):</strong>
                <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {form.hembras.map((id: number) => {
                    const h = hembras.find((x) => x.id === id);
                    return (
                      <span key={id} style={{ ...s.btnGhost, cursor: 'default' }}>
                        {h?.codigo || id}
                      </span>
                    );
                  })}
                </div>
              </div>
              {form.peso_antes !== '' && (
                <div style={{ marginBottom: '0.75rem' }}>
                  <strong>Peso antes:</strong> {form.peso_antes} g
                </div>
              )}
              {form.peso_despues !== '' && (
                <div style={{ marginBottom: '0.75rem' }}>
                  <strong>Peso después:</strong> {form.peso_despues} g (
                  {fechaCorta(form.fecha_peso_despues || hoyLocal())})
                </div>
              )}
              {form.notas && (
                <div style={{ marginBottom: '0.75rem' }}>
                  <strong>Notas:</strong> {form.notas}
                </div>
              )}
              <div style={{ display: 'flex', gap: '0.7rem', flexWrap: 'wrap' }}>
                <button type="button" style={s.btnGhost} onClick={() => setStep(1)} disabled={loading}>
                  Volver
                </button>
                <button type="button" style={s.btn} onClick={() => confirmar()} disabled={loading}>
                  {loading ? 'Registrando...' : 'Confirmar y registrar'}
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div style={s.card}>
              <h3 style={{ marginTop: 0 }}>Resultados / Resumen</h3>
              {result ? (
                <div>
                  <div style={{ marginBottom: '0.75rem' }}>
                    <strong>Empadre #:</strong> {result.id}
                  </div>
                  <div style={{ marginBottom: '0.75rem' }}>
                    <strong>Fecha:</strong> {result.fecha || form.fecha}
                  </div>
                  <div style={{ marginBottom: '0.75rem' }}>
                    <strong>Hembras:</strong> {(result.hembras || form.hembras).join(', ')}
                  </div>
                  {result.id_macho && (
                    <div style={{ marginBottom: '0.75rem' }}>
                      <strong>Macho ID:</strong> {result.id_macho}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '0.7rem', flexWrap: 'wrap', marginTop: '1rem' }}>
                    <button type="button" style={s.btn} onClick={resetWizard}>
                      Registrar nuevo empadre
                    </button>
                  </div>
                </div>
              ) : (
                <div>No hay resultado</div>
              )}
            </div>
          )}
        </>
      )}

      {!registra && (
        <>
          <div style={s.tableScroll}>
            <table style={s.table}>
              <thead>
                <tr>
                  <th style={s.th}>N.º</th>
                  <th style={s.th}>Fecha</th>
                  <th style={s.th}>Macho</th>
                  <th style={s.th}>Hembras</th>
                </tr>
              </thead>
              <tbody>
                {empadres.map((e) => (
                  <tr key={e.id}>
                    <td style={s.td}>{e.id}</td>
                    <td style={s.td}>{String(e.fecha).slice(0, 10)}</td>
                    <td style={s.td}>{e.macho_codigo || '—'}</td>
                    <td style={s.td}>{e.ids_hembras?.length ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!loading && empadres.length === 0 && <p style={s.muted}>Todavía no hay empadres.</p>}
        </>
      )}
    </div>
  );
};

export default Empadres;
