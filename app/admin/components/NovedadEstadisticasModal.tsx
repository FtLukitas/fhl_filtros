'use client';

import { useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import AccessibleModal from '@/app/components/AccessibleModal';

const STORAGE_KEY = 'fhl_novedad_estadisticas_v1';

const listeners = new Set<() => void>();

function emitirCambio() {
  for (const listener of listeners) {
    listener();
  }
}

function suscribir(callback: () => void): () => void {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) {
      callback();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(callback);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

function obtenerSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

function obtenerServerSnapshot(): boolean {
  return false;
}

function marcarComoVista() {
  try {
    window.localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // Ignorar fallo de almacenamiento en modo privado restrictivo
  }
  emitirCambio();
}

const NOVEDADES = [
  {
    titulo: 'Consultor por filtro',
    detalle:
      'Filtrá por semana, mes, año o rango personalizado para ver exactamente quién pidió cada código y cuántas unidades compró.',
    icono: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
    ),
  },
  {
    titulo: 'Rankings y Pareto ABC',
    detalle:
      'Detectá los filtros más y menos vendidos, los que no tienen rotación y las combinaciones que suelen pedirse juntas.',
    icono: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="18" y1="20" x2="18" y2="10" />
        <line x1="12" y1="20" x2="12" y2="4" />
        <line x1="6" y1="20" x2="6" y2="14" />
      </svg>
    ),
  },
  {
    titulo: 'Clientes y velocidad de pago',
    detalle:
      'Compará quién compra más o menos, quién paga más rápido o más lento y revisá la antigüedad de deuda FIFO por pedido.',
    icono: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
    ),
  },
  {
    titulo: 'Exportación Excel y mejoras de uso',
    detalle:
      'Descargá reportes completos en Excel (.xlsx), comprobantes PDF ordenados por código FHL y navegación con Atrás y Adelante.',
    icono: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
    ),
  },
];

/**
 * Diálogo de bienvenida mostrado una sola vez por navegador para anunciar
 * la incorporación del módulo de Estadísticas del Sistema.
 */
export default function NovedadEstadisticasModal() {
  const pathname = usePathname();
  const router = useRouter();
  const pendiente = useSyncExternalStore(suscribir, obtenerSnapshot, obtenerServerSnapshot);

  const abierto = pendiente && pathname !== '/admin/estadisticas';

  const cerrar = () => {
    marcarComoVista();
  };

  const irAEstadisticas = () => {
    marcarComoVista();
    router.push('/admin/estadisticas');
  };

  return (
    <AccessibleModal
      open={abierto}
      onClose={cerrar}
      labelledBy="novedad-estadisticas-titulo"
      maxWidthClass="max-w-lg"
      zIndexClass="z-50"
    >
      <div className="p-5 sm:p-6 space-y-5">
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-900 border border-blue-100 shrink-0">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="18" y1="20" x2="18" y2="10" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="14" />
              </svg>
            </div>
            <h2
              id="novedad-estadisticas-titulo"
              className="text-lg font-bold text-slate-900 tracking-tight leading-snug"
            >
              Nuevo Panel de Estadísticas
            </h2>
          </div>

          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar aviso"
            className="min-w-[36px] min-h-[36px] rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
          Sumamos una nueva sección de <strong className="text-slate-900">Estadísticas</strong> para
          analizar pedidos, productos, clientes, cobranzas y salud del catálogo en tiempo real.
        </p>

        {/* Destacados */}
        <ul className="space-y-2.5">
          {NOVEDADES.map((item) => (
            <li
              key={item.titulo}
              className="flex items-start gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200/80"
            >
              <div className="p-1.5 rounded-md bg-white text-blue-900 border border-slate-200 shrink-0 mt-0.5">
                {item.icono}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">{item.titulo}</p>
                <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">{item.detalle}</p>
              </div>
            </li>
          ))}
        </ul>

        {/* Acciones */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={cerrar}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Entendido
          </button>
          <button
            type="button"
            onClick={irAEstadisticas}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold transition-colors shadow-xs inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            <span>Ir a Estadísticas</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </button>
        </div>
      </div>
    </AccessibleModal>
  );
}
