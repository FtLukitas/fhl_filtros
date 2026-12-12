'use client';

import { useState, useEffect, useId, useRef } from 'react';
import { supabase } from '../../../../lib/supabase';
import type { Filtro } from '../../../../lib/types';

interface BuscadorFiltroAutocompletarProps {
  onSeleccionar: (filtro: Filtro | { codigo_fhl: string }) => void;
}

export default function BuscadorFiltroAutocompletar({ onSeleccionar }: BuscadorFiltroAutocompletarProps) {
  const listboxId = useId();
  const [texto, setTexto] = useState('');
  const [sugerencias, setSugerencias] = useState<Filtro[]>([]);
  const [cargando, setCargando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [indiceActivo, setIndiceActivo] = useState(-1);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);

  // Cerrar dropdown al clickear fuera
  useEffect(() => {
    const handleClickFuera = (e: MouseEvent) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickFuera);
    return () => document.removeEventListener('mousedown', handleClickFuera);
  }, []);

  // Buscar con debounce y protección de secuencia
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (texto.trim().length < 2) {
      return;
    }

    const requestId = ++seqRef.current;

    debounceRef.current = setTimeout(async () => {
      setCargando(true);
      setErrorBusqueda(null);
      // Normalizar y escapar delimitadores PostgREST / LIKE
      const termino = texto
        .trim()
        .replace(/[-\s,()]/g, '')
        .replace(/[%_]/g, (c) => `\\${c}`);

      if (!termino) {
        if (requestId === seqRef.current) {
          setSugerencias([]);
          setCargando(false);
        }
        return;
      }

      const { data, error } = await supabase
        .from('Tabla A')
        .select('id, codigo_fhl, activo, precio, descripcion_aplicacion')
        .or('eliminado.is.null,eliminado.eq.false')
        .or(`codigo_fhl.ilike.%${termino}%,buscador_unificado.ilike.%${termino}%`)
        .limit(8);

      if (requestId !== seqRef.current) return;

      if (error) {
        console.error('Error buscando filtros:', error);
        setErrorBusqueda('Error al consultar el catálogo.');
        setSugerencias([]);
        setAbierto(false);
      } else {
        setSugerencias((data as Filtro[]) || []);
        setAbierto(true);
        setIndiceActivo(-1);
      }
      setCargando(false);
    }, 350);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [texto]);

  // Mantener opción activa visible en scroll al usar flechas
  useEffect(() => {
    if (abierto && indiceActivo >= 0) {
      optionRefs.current[indiceActivo]?.scrollIntoView({ block: 'nearest' });
    }
  }, [abierto, indiceActivo]);

  const seleccionar = (filtro: Filtro | { codigo_fhl: string }) => {
    onSeleccionar(filtro);
    setTexto('');
    setSugerencias([]);
    setAbierto(false);
    setIndiceActivo(-1);
    inputRef.current?.focus();
  };

  const handleAgregarManual = () => {
    const trimmed = texto.trim();
    if (!trimmed) return;
    const exacta = sugerencias.find(
      (s) => s.codigo_fhl.toLowerCase() === trimmed.toLowerCase()
    );
    seleccionar(exacta || { codigo_fhl: trimmed.toUpperCase() });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      if (!abierto && sugerencias.length > 0) {
        setAbierto(true);
        setIndiceActivo(0);
        return;
      }
      if (!abierto) return;
      e.preventDefault();
      setIndiceActivo((prev) => (prev < sugerencias.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      if (!abierto) return;
      e.preventDefault();
      setIndiceActivo((prev) => (prev > 0 ? prev - 1 : sugerencias.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (abierto && indiceActivo >= 0 && sugerencias[indiceActivo]) {
        seleccionar(sugerencias[indiceActivo]);
      } else if (texto.trim().length > 0) {
        handleAgregarManual();
      }
    } else if (e.key === 'Escape') {
      setAbierto(false);
    }
  };

  return (
    <div ref={contenedorRef} className="relative">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={abierto}
            aria-haspopup="listbox"
            aria-controls={abierto ? listboxId : undefined}
            aria-activedescendant={abierto && indiceActivo >= 0 ? `${listboxId}-opt-${indiceActivo}` : undefined}
            aria-label="Buscar código de filtro en catálogo o escribir uno nuevo"
            value={texto}
            onChange={(e) => {
              const val = e.target.value;
              setTexto(val);
              if (val.trim().length < 2) {
                setSugerencias([]);
                setAbierto(false);
                setErrorBusqueda(null);
              }
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (sugerencias.length > 0 || (texto.trim().length >= 2 && !cargando)) {
                setAbierto(true);
              }
            }}
            placeholder="Buscar código (ej: FHL-001) o escribir nuevo..."
            className="w-full border border-slate-300 rounded-md pl-9 pr-16 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-colors"
          />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {cargando && (
              <div className="h-4 w-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
            )}
            <button
              type="button"
              onClick={handleAgregarManual}
              disabled={!texto.trim()}
              title={texto.trim() ? `Agregar "${texto.trim()}" al presupuesto` : 'Escribí un código para agregar'}
              aria-label={texto.trim() ? `Agregar código ${texto.trim()} al presupuesto` : 'Agregar ítem manual'}
              className="p-1.5 min-w-[34px] min-h-[34px] rounded-md bg-blue-900 hover:bg-blue-800 text-white disabled:opacity-40 disabled:hover:bg-blue-900 disabled:cursor-not-allowed transition-all flex items-center justify-center shadow-xs active:scale-95 cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {errorBusqueda && (
        <p role="alert" className="text-xs text-red-700 font-semibold mt-1.5">
          {errorBusqueda}
        </p>
      )}

      {/* Dropdown de sugerencias */}
      {abierto && sugerencias.length > 0 && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Sugerencias de filtros"
          className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg max-h-64 overflow-y-auto"
        >
          {sugerencias.map((filtro, idx) => (
            <button
              key={filtro.id}
              ref={(el) => {
                optionRefs.current[idx] = el;
              }}
              id={`${listboxId}-opt-${idx}`}
              type="button"
              role="option"
              aria-selected={idx === indiceActivo}
              onClick={() => seleccionar(filtro)}
              className={`w-full text-left px-3 py-2.5 min-h-[40px] text-sm transition-colors border-b border-slate-100 last:border-b-0 cursor-pointer ${
                idx === indiceActivo
                  ? 'bg-blue-50 text-blue-900 font-bold'
                  : 'hover:bg-slate-50 text-slate-700'
              }`}
            >
              <span className="font-bold text-blue-900">{filtro.codigo_fhl}</span>
              {filtro.activo === false && (
                <span className="ml-2 px-1.5 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  Interno
                </span>
              )}
              {filtro.descripcion_aplicacion && (
                <span className="text-slate-600 ml-2 text-xs truncate">
                  {filtro.descripcion_aplicacion.slice(0, 60)}
                  {filtro.descripcion_aplicacion.length > 60 ? '...' : ''}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Dropdown sin resultados pero con opción de agregar */}
      {abierto && sugerencias.length === 0 && texto.trim().length >= 2 && !cargando && !errorBusqueda && (
        <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg p-3 text-center">
          <p className="text-xs text-slate-600 mb-2">
            No se encontró <span className="font-bold text-slate-800 font-mono">&quot;{texto.trim()}&quot;</span> en el catálogo.
          </p>
          <button
            type="button"
            onClick={handleAgregarManual}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Agregar como nuevo filtro
          </button>
        </div>
      )}
    </div>
  );
}
