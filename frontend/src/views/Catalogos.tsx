'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s } from '@/lib/ui';
import { mensajeDeError } from '@/lib/errores';

/** Razas y categorías */
const Catalogos = () => {
  const [razas, setRazas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [razaNombre, setRazaNombre] = useState('');
  const [catNombre, setCatNombre] = useState('');
  const [proposito, setProposito] = useState('empadre');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([
        api.get('/cuyes/catalogs/breeds'),
        api.get('/cuyes/catalogs/categories'),
      ]);
      setRazas(r.data);
      setCategorias(c.data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudieron cargar catálogos'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addRaza = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/cuyes/catalogs/breeds', { nombre: razaNombre });
      setOk('Raza agregada');
      setRazaNombre('');
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'Error al crear raza'));
    }
  };

  const addCat = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/cuyes/catalogs/categories', {
        nombre: catNombre,
        proposito_area: proposito,
      });
      setOk('Categoría agregada');
      setCatNombre('');
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'Error al crear categoría'));
    }
  };

  const deactivateRaza = async (id, nombre) => {
    setError('');
    setOk('');
    try {
      await api.patch(`/cuyes/catalogs/breeds/${id}/deactivate`);
      setOk(`Raza "${nombre}" desactivada`);
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo desactivar la raza'));
    }
  };

  const deactivateCategoria = async (id, nombre) => {
    setError('');
    setOk('');
    try {
      await api.patch(`/cuyes/catalogs/categories/${id}/deactivate`);
      setOk(`Categoría "${nombre}" desactivada`);
      load();
    } catch (err) {
      if (err.response?.status === 404) {
        setError('Endpoint de deactivate categoría no disponible aún');
      } else {
        setError(mensajeDeError(err, 'No se pudo desactivar la categoría'));
      }
    }
  };

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Catálogos del módulo cuyes</h1>
      <p style={s.sub}>Razas/líneas y categorías productivas</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '1.5rem' }}>
        <div style={s.card}>
          <h3 style={{ marginTop: 0 }}>Razas</h3>
          <form onSubmit={addRaza} style={s.row}>
            <input
              style={s.input}
              required
              placeholder="Nueva raza"
              value={razaNombre}
              onChange={(e) => setRazaNombre(e.target.value)}
            />
            <button type="submit" style={s.btn}>
              Agregar
            </button>
          </form>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {razas.map((r) => (
              <li
                key={r.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  padding: '0.35rem 0',
                  borderBottom: '1px solid #E0D3BF',
                }}
              >
                <span>{r.nombre}</span>
                <button type="button" style={s.btnDanger} onClick={() => deactivateRaza(r.id, r.nombre)}>
                  Desactivar
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div style={s.card}>
          <h3 style={{ marginTop: 0 }}>Categorías</h3>
          <form onSubmit={addCat} style={s.row}>
            <input
              style={s.input}
              required
              placeholder="Nueva categoría"
              value={catNombre}
              onChange={(e) => setCatNombre(e.target.value)}
            />
            <select style={s.select} value={proposito} onChange={(e) => setProposito(e.target.value)}>
              <option value="empadre">Empadre</option>
              <option value="gestacion_maternidad">Gestación / maternidad</option>
              <option value="recria_hembras">Recría hembras</option>
              <option value="recria_machos">Recría machos</option>
              <option value="reproductores_machos">Reproductores machos</option>
              <option value="engorde_descarte">Engorde / descarte</option>
              <option value="cuarentena">Cuarentena</option>
            </select>
            <button type="submit" style={s.btn}>
              Agregar
            </button>
          </form>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {categorias.map((c) => (
              <li
                key={c.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  padding: '0.35rem 0',
                  borderBottom: '1px solid #E0D3BF',
                }}
              >
                <span>
                  {c.nombre} {c.proposito_area ? `(${c.proposito_area})` : ''}
                </span>
                <button
                  type="button"
                  style={s.btnDanger}
                  onClick={() => deactivateCategoria(c.id, c.nombre)}
                >
                  Desactivar
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default Catalogos;
