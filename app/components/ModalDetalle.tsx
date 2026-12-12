'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { Filtro } from '../../lib/types';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const extraerMedida = (texto: string | null, etiqueta: string) => {
  if (!texto) return '-';
  const regex = new RegExp(`${etiqueta}:\\s*(\\d+(?:[.,]\\d+)?)`, 'i');
  const coincidencia = texto.match(regex);
  return coincidencia ? coincidencia[1] : '-';
};

const normalizarImagenes = (imagenes: string | string[] | null | undefined): string[] => {
  if (!imagenes) return [];
  if (Array.isArray(imagenes)) {
    return imagenes
      .filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
      .map((img) => img.trim());
  }
  if (typeof imagenes === 'string') {
    const trimmed = imagenes.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
          .map((img) => img.trim());
      }
      if (typeof parsed === 'string' && parsed.trim().length > 0) {
        return [parsed.trim()];
      }
    } catch {
      return [trimmed];
    }
  }
  return [];
};

const copiarAlPortapapeles = async (texto: string): Promise<boolean> => {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch {
      // Fallback para orígenes HTTP sin permisos clipboard
    }
  }

  try {
    const el = document.createElement('textarea');
    el.value = texto;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
};

interface ModalDetalleProps {
  filtro: Filtro | null;
  onCerrar: () => void;
}

export default function ModalDetalle({ filtro, onCerrar }: ModalDetalleProps) {
  const pathname = usePathname();
  const [estadoImagen, setEstadoImagen] = useState<{
    codigo: string;
    indice: number;
    zoom: boolean;
    fallidas: number[];
  }>({ codigo: '', indice: 0, zoom: false, fallidas: [] });
  const [copiado, setCopiado] = useState(false);

  const modalCardRef = useRef<HTMLDivElement>(null);
  const zoomDialogRef = useRef<HTMLDivElement>(null);
  const zoomCloseBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusModalRef = useRef<HTMLElement | null>(null);
  const prevFocusZoomRef = useRef<HTMLElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const codigoActual = filtro?.codigo_fhl || '';
  const indiceImagen = estadoImagen.codigo === codigoActual ? estadoImagen.indice : 0;
  const zoomActivo = estadoImagen.codigo === codigoActual ? estadoImagen.zoom : false;
  const imagenesFallidas = estadoImagen.codigo === codigoActual ? estadoImagen.fallidas : [];

  const setIndiceImagen = (idx: number) => {
    setEstadoImagen((prev) => ({
      codigo: codigoActual,
      indice: idx,
      zoom: prev.codigo === codigoActual ? prev.zoom : false,
      fallidas: prev.codigo === codigoActual ? prev.fallidas : [],
    }));
  };

  const abrirZoom = () => {
    prevFocusZoomRef.current = document.activeElement as HTMLElement | null;
    setEstadoImagen((prev) => ({
      codigo: codigoActual,
      indice: prev.codigo === codigoActual ? prev.indice : 0,
      zoom: true,
      fallidas: prev.codigo === codigoActual ? prev.fallidas : [],
    }));
  };

  const cerrarZoom = useCallback(() => {
    setEstadoImagen((prev) => ({
      codigo: codigoActual,
      indice: prev.codigo === codigoActual ? prev.indice : 0,
      zoom: false,
      fallidas: prev.codigo === codigoActual ? prev.fallidas : [],
    }));
    const target = prevFocusZoomRef.current;
    if (target && target.isConnected) {
      requestAnimationFrame(() => target.focus());
    }
  }, [codigoActual]);

  const marcarImagenFallida = (idx: number) => {
    setEstadoImagen((prev) => {
      const actuales = prev.codigo === codigoActual ? prev.fallidas : [];
      if (actuales.includes(idx)) return prev;
      return {
        codigo: codigoActual,
        indice: prev.codigo === codigoActual ? prev.indice : 0,
        zoom: false,
        fallidas: [...actuales, idx],
      };
    });
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Bloqueo seguro de scroll + gestión de foco al abrir/cerrar modal
  useEffect(() => {
    if (!filtro) return;

    prevFocusModalRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const raf = requestAnimationFrame(() => {
      const card = modalCardRef.current;
      if (!card) return;
      const focusables = Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        card.focus();
      }
    });

    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      const prev = prevFocusModalRef.current;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [filtro]);

  // Enfocar botón cerrar al abrir zoom
  useEffect(() => {
    if (!zoomActivo) return;
    const raf = requestAnimationFrame(() => {
      zoomCloseBtnRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [zoomActivo]);

  // Escape y Focus Trap en el diálogo activo (zoom primero, luego ficha)
  useEffect(() => {
    if (!filtro) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (zoomActivo) {
          cerrarZoom();
        } else {
          onCerrar();
        }
        return;
      }

      if (e.key === 'Tab') {
        const contenedor = zoomActivo ? zoomDialogRef.current : modalCardRef.current;
        if (!contenedor) return;

        const focusables = Array.from(
          contenedor.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);

        if (focusables.length === 0) {
          e.preventDefault();
          contenedor.focus();
          return;
        }

        const primero = focusables[0];
        const ultimo = focusables[focusables.length - 1];
        const activo = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!activo || activo === primero || !contenedor.contains(activo)) {
            e.preventDefault();
            ultimo.focus();
          }
        } else if (!activo || activo === ultimo || !contenedor.contains(activo)) {
          e.preventDefault();
          primero.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filtro, onCerrar, zoomActivo, cerrarZoom]);

  const compartirFiltro = useCallback(async () => {
    if (!filtro?.codigo_fhl || typeof window === 'undefined') return;
    const url = `${window.location.origin}${pathname}?filtro=${encodeURIComponent(filtro.codigo_fhl)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `FHL ${filtro.codigo_fhl}`, url });
        return;
      }
    } catch {
      // Continuar al fallback de portapapeles
    }
    const ok = await copiarAlPortapapeles(url);
    if (ok) {
      setCopiado(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiado(false), 1800);
    }
  }, [filtro, pathname]);

  if (!filtro) return null;

  const listaImagenes = normalizarImagenes(filtro.imagen_url);
  const imagenActualRota = imagenesFallidas.includes(indiceImagen);

  return (
    <>
      <div
        className="fixed inset-0 bg-slate-900/70 z-[900] flex items-center justify-center p-4 fhl-fade-in"
        onClick={onCerrar}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-filtro-titulo"
      >
        <div
          ref={modalCardRef}
          tabIndex={-1}
          className="bg-white rounded-lg shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh] fhl-zoom-in relative focus:outline-none"
          onClick={(e) => e.stopPropagation()}
        >
          {/* HEADER */}
          <div className="bg-blue-900 p-5 sm:p-6 flex justify-between items-center gap-3 text-white">
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-blue-200 uppercase tracking-widest block">
                Ficha Técnica FHL
              </span>
              <h2 id="modal-filtro-titulo" className="text-2xl sm:text-3xl font-bold break-words font-mono">
                {filtro.codigo_fhl}
              </h2>
            </div>

            <div className="flex items-center gap-4 sm:gap-6 shrink-0">
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={compartirFiltro}
                  aria-label="Compartir enlace directo de este filtro"
                  className="text-white hover:text-emerald-200 w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                  title="Compartir"
                >
                  {copiado ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" />
                      <polyline points="16 6 12 2 8 6" />
                      <line x1="12" y1="2" x2="12" y2="15" />
                    </svg>
                  )}
                </button>
                <span className="text-[11px] text-blue-100">{copiado ? 'Copiado' : 'Compartir'}</span>
                <span className="sr-only" role="status" aria-live="polite">
                  {copiado ? 'Enlace copiado al portapapeles' : ''}
                </span>
              </div>

              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={onCerrar}
                  className="text-white hover:text-red-200 font-bold text-2xl w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                  aria-label="Cerrar ficha técnica"
                >
                  &times;
                </button>
                <span className="text-[11px] text-blue-100">Salir</span>
              </div>
            </div>
          </div>

          {/* CONTENIDO SCROLLEABLE */}
          <div className="p-5 sm:p-6 overflow-y-auto">
            <div className="mb-6">
              <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                Equivalencias OEM / Cruzadas
              </p>
              <p className="text-slate-800 font-medium text-sm">
                {filtro.equivalencias || 'Sin equivalencias registradas.'}
              </p>
            </div>

            {/* VISOR DE IMÁGENES */}
            <div className="mb-6">
              <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
                Vista del Producto
              </p>

              {listaImagenes.length > 0 && !imagenActualRota ? (
                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={abrirZoom}
                    aria-label="Ampliar imagen del filtro a pantalla completa"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 md:p-4 flex items-center justify-center h-[260px] md:h-[360px] overflow-hidden shadow-inner transition-colors cursor-zoom-in hover:border-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <img
                      src={listaImagenes[indiceImagen]}
                      alt={`Filtro FHL ${filtro.codigo_fhl} - Imagen ${indiceImagen + 1} de ${listaImagenes.length}`}
                      className="w-full h-full object-contain"
                      loading="lazy"
                      decoding="async"
                      onError={() => marcarImagenFallida(indiceImagen)}
                    />
                  </button>

                  {listaImagenes.length > 1 && (
                    <div
                      className="flex gap-3 overflow-x-auto py-2 justify-center"
                      role="group"
                      aria-label="Miniaturas de producto"
                    >
                      {listaImagenes.map((url: string, idx: number) => (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          aria-pressed={indiceImagen === idx}
                          aria-label={`Ver imagen ${idx + 1} de ${listaImagenes.length}`}
                          onClick={() => setIndiceImagen(idx)}
                          className={`w-20 h-16 md:w-24 md:h-20 rounded-md border-2 shrink-0 overflow-hidden bg-slate-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${
                            indiceImagen === idx
                              ? 'border-blue-700 shadow-md ring-2 ring-blue-100'
                              : 'border-slate-200 hover:border-blue-400 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={url}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-contain p-1 mix-blend-multiply"
                            alt={`Miniatura ${idx + 1}`}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full bg-slate-50 border border-slate-200 rounded-lg p-6 flex items-center justify-center h-[240px] shadow-inner">
                  <div className="text-slate-500 flex flex-col items-center gap-2 select-none">
                    <svg
                      width="44"
                      height="44"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 10 5 21" />
                    </svg>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Imagen no disponible
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* DIMENSIONES */}
            <div className="mb-6">
              <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
                Dimensiones Nominales (mm)
              </p>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-slate-50 border border-slate-200 rounded-md p-3">
                  <span className="text-[11px] text-slate-600 font-bold uppercase block mb-1">
                    Largo (A)
                  </span>
                  <span className="text-xl sm:text-2xl font-mono font-bold text-blue-900">
                    {extraerMedida(filtro.dimensiones, 'Largo')}
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-md p-3">
                  <span className="text-[11px] text-slate-600 font-bold uppercase block mb-1">
                    Ancho (B)
                  </span>
                  <span className="text-xl sm:text-2xl font-mono font-bold text-blue-900">
                    {extraerMedida(filtro.dimensiones, 'Ancho')}
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-md p-3">
                  <span className="text-[11px] text-slate-600 font-bold uppercase block mb-1">
                    Alto (H)
                  </span>
                  <span className="text-xl sm:text-2xl font-mono font-bold text-blue-900">
                    {extraerMedida(filtro.dimensiones, 'Alto')}
                  </span>
                </div>
              </div>
            </div>

            {/* APLICACIÓN */}
            <div className="bg-blue-50 border border-blue-200 rounded-md p-5">
              <p className="text-xs font-bold text-blue-900 uppercase tracking-wider mb-2">
                Aplicación Detallada
              </p>
              <p className="text-slate-800 leading-relaxed whitespace-pre-wrap text-sm">
                {filtro.descripcion_aplicacion ||
                  'No hay información de aplicación cargada para este filtro.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ZOOM FULLSCREEN (hermano directo fuera del contenedor scrolleable) */}
      {zoomActivo && listaImagenes.length > 0 && !imagenActualRota && (
        <div
          ref={zoomDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de la imagen del filtro"
          className="fixed inset-0 z-[1000] bg-slate-900/95 flex items-center justify-center p-4 md:p-10 cursor-zoom-out fhl-fade-in focus:outline-none"
          onClick={cerrarZoom}
        >
          <img
            src={listaImagenes[indiceImagen]}
            alt={`Vista ampliada del filtro FHL ${filtro.codigo_fhl}`}
            className="max-w-full max-h-full object-contain drop-shadow-2xl"
          />
          <button
            ref={zoomCloseBtnRef}
            type="button"
            aria-label="Cerrar vista ampliada"
            onClick={(e) => {
              e.stopPropagation();
              cerrarZoom();
            }}
            className="absolute top-6 md:top-10 right-6 md:right-10 min-h-[44px] text-white font-bold bg-slate-800/90 hover:bg-slate-700 border border-white/25 transition-colors px-4 py-2.5 rounded-full text-xs uppercase tracking-wider cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Cerrar [ESC]
          </button>
        </div>
      )}
    </>
  );
}
