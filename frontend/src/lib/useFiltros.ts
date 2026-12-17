'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { filtrosActivos, type Filtros } from './filtros';

/**
 * Estado de los filtros de una pantalla (#64). `iniciales` debe definirse fuera del
 * componente (no cambia entre renders). Con `clave`, los filtros se recuerdan al
 * volver a la pantalla durante la sesión del navegador.
 */
export function useFiltros<T extends Filtros>(iniciales: T, clave?: string) {
  const [filtros, setFiltros] = useState<T>(iniciales);
  // Se leen después de montar, para que el primer render sea igual en servidor y navegador.
  const leidos = useRef(!clave);

  useEffect(() => {
    if (!clave) return;
    try {
      const guardados = JSON.parse(sessionStorage.getItem(`filtros:${clave}`) || 'null');
      if (guardados) setFiltros((f) => ({ ...f, ...guardados }));
    } catch {
      /* sin almacenamiento o con datos dañados: se empieza sin filtros */
    }
    leidos.current = true;
  }, [clave]);

  useEffect(() => {
    if (!clave || !leidos.current) return;
    try {
      sessionStorage.setItem(`filtros:${clave}`, JSON.stringify(filtros));
    } catch {
      /* sin almacenamiento: los filtros duran lo que dure la pantalla */
    }
  }, [clave, filtros]);

  const poner = useCallback((campo: keyof T, valor: string) => setFiltros((f) => ({ ...f, [campo]: valor })), []);
  const limpiar = useCallback(() => setFiltros(iniciales), [iniciales]);

  return { filtros, poner, limpiar, setFiltros, activos: filtrosActivos(filtros, iniciales) };
}

/** Devuelve `valor` cuando deja de cambiar durante `ms` (la búsqueda espera a que se deje de escribir). */
export function useRetardado<T>(valor: T, ms = 300): T {
  const [retardado, setRetardado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setRetardado(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return retardado;
}
