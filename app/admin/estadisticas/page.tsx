'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { construirUrlQuery, urlActualConQuery, type QueryParamValue } from '@/lib/url-state';
import { fetchAllRows } from '@/lib/supabase-pagination';
import {
  FILTROS_ESTADISTICAS_DEFAULT,
  calcularEstadisticasCompletas,
  type DatosCrudosEstadisticas,
  type FiltrosEstadisticas,
  type GranularidadTemporal,
  type PeriodoPreset,
} from '@/lib/estadisticas';
import type {
  Cliente,
  EstadoPedido,
  Filtro,
  ItemListaPrecio,
  ItemPedido,
  ListaPrecio,
  MovimientoSaldo,
  Pago,
  Pedido,
  PrecioCliente,
  Vehiculo,
} from '@/lib/types';
import TabResumen, { type TabEstadisticasId } from './components/TabResumen';
import TabConsultorFiltro from './components/TabConsultorFiltro';
import TabFiltros from './components/TabFiltros';
import TabClientes from './components/TabClientes';
import TabCobranzas from './components/TabCobranzas';
import TabPedidos from './components/TabPedidos';
import TabSistema from './components/TabSistema';

const PERIODOS_PILLS: { id: PeriodoPreset; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'esta_semana', label: 'Esta semana' },
  { id: 'ultimos_7', label: '7 días' },
  { id: 'este_mes', label: 'Este mes' },
  { id: 'ultimos_30', label: '30 días' },
  { id: 'ultimos_90', label: '90 días' },
  { id: 'este_anio', label: 'Este año' },
  { id: 'todo', label: 'Todo' },
  { id: 'personalizado', label: 'Personalizado' },
];

const TABS_VALIDOS: TabEstadisticasId[] = [
  'resumen',
  'consultor',
  'filtros',
  'clientes',
  'cobranzas',
  'pedidos',
  'sistema',
];

const PERIODOS_VALIDOS: PeriodoPreset[] = PERIODOS_PILLS.map((p) => p.id);

function EstadisticasContenido() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab') as TabEstadisticasId | null;
  const filtroParam = searchParams.get('filtro');
  const periodoParam = searchParams.get('periodo') as PeriodoPreset | null;
  const clienteParam = searchParams.get('cliente') || '';

  const tabActiva: TabEstadisticasId =
    tabParam && TABS_VALIDOS.includes(tabParam)
      ? tabParam
      : filtroParam
      ? 'consultor'
      : 'resumen';

  const codigoConsultado = (filtroParam || '').trim().toUpperCase();
  const periodoActivo: PeriodoPreset =
    periodoParam && PERIODOS_VALIDOS.includes(periodoParam) ? periodoParam : 'todo';

  const [datosCrudos, setDatosCrudos] = useState<DatosCrudosEstadisticas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [ultimaActualizacion, setUltimaActualizacion] = useState<string | null>(null);

  const [filtrosAvanzados, setFiltrosAvanzados] = useState<FiltrosEstadisticas>(
    FILTROS_ESTADISTICAS_DEFAULT
  );
  const [mostrarAvanzados, setMostrarAvanzados] = useState(false);
  const tabRefs = useRef<Partial<Record<TabEstadisticasId, HTMLButtonElement | null>>>({});

  const filtros: FiltrosEstadisticas = useMemo(
    () => ({
      ...filtrosAvanzados,
      periodo: periodoActivo,
      clienteId: clienteParam,
    }),
    [filtrosAvanzados, periodoActivo, clienteParam]
  );

  const navegarQuery = useCallback(
    (updates: Record<string, QueryParamValue>, mode: 'push' | 'replace' = 'push') => {
      const actual = urlActualConQuery(pathname, searchParams);
      const destino = construirUrlQuery(pathname, searchParams, updates);
      if (destino === actual) return;
      if (mode === 'replace') router.replace(destino, { scroll: false });
      else router.push(destino, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const obtenerDatosDesdeSupabase = useCallback(async (): Promise<DatosCrudosEstadisticas> => {
    const [
      pedidos,
      itemsPedido,
      clientes,
      pagos,
      movimientosSaldo,
      filtrosCatalogo,
      vehiculos,
      listasPrecios,
      itemsListaPrecio,
      preciosCliente,
    ] = await Promise.all([
      fetchAllRows<Pedido>('pedidos'),
      fetchAllRows<ItemPedido>('items_pedido'),
      fetchAllRows<Cliente>('clientes'),
      fetchAllRows<Pago>('pagos'),
      fetchAllRows<MovimientoSaldo>('movimientos_saldo'),
      fetchAllRows<Filtro>('Tabla A'),
      fetchAllRows<Vehiculo>('Tabla B'),
      fetchAllRows<ListaPrecio>('listas_precios'),
      fetchAllRows<ItemListaPrecio>('items_lista_precio'),
      fetchAllRows<PrecioCliente>('precios_cliente'),
    ]);

    return {
      pedidos,
      itemsPedido,
      clientes,
      pagos,
      movimientosSaldo,
      filtrosCatalogo,
      vehiculos,
      listasPrecios,
      itemsListaPrecio,
      preciosCliente,
    };
  }, []);

  const cargarTodo = useCallback(async () => {
    if (datosCrudos) {
      setActualizando(true);
    } else {
      setCargando(true);
    }
    setErrorCarga(null);
    setErrorAccion(null);
    try {
      const datos = await obtenerDatosDesdeSupabase();
      setDatosCrudos(datos);
      setUltimaActualizacion(
        new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudieron cargar los datos de estadísticas.';
      console.error('Error al cargar estadísticas:', err);
      if (datosCrudos) {
        setErrorAccion(msg);
      } else {
        setErrorCarga(msg);
      }
    } finally {
      setCargando(false);
      setActualizando(false);
    }
  }, [obtenerDatosDesdeSupabase, datosCrudos]);

  useEffect(() => {
    let cancelado = false;
    obtenerDatosDesdeSupabase()
      .then((datos) => {
        if (cancelado) return;
        setDatosCrudos(datos);
        setUltimaActualizacion(
          new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
        );
        setErrorCarga(null);
      })
      .catch((err: unknown) => {
        if (cancelado) return;
        const msg = err instanceof Error ? err.message : 'No se pudieron cargar los datos de estadísticas.';
        console.error('Error al cargar estadísticas:', err);
        setErrorCarga(msg);
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [obtenerDatosDesdeSupabase]);

  const resultado = useMemo(() => {
    if (!datosCrudos) return null;
    return calcularEstadisticasCompletas(datosCrudos, filtros);
  }, [datosCrudos, filtros]);

  const opcionesClientes = useMemo(() => {
    if (!datosCrudos) return [];
    return [...datosCrudos.clientes]
      .filter((c) => !c.eliminado)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [datosCrudos]);

  const opcionesTipoCliente = useMemo(() => {
    if (!datosCrudos) return [];
    const set = new Set<string>();
    for (const c of datosCrudos.clientes) {
      if (!c.eliminado) set.add(c.tipo_cliente || 'Sin especificar');
    }
    return Array.from(set).sort();
  }, [datosCrudos]);

  const opcionesPlazoPago = useMemo(() => {
    if (!datosCrudos) return [];
    const set = new Set<string>();
    for (const c of datosCrudos.clientes) {
      if (!c.eliminado) set.add(c.plazo_pago || 'Sin especificar');
    }
    return Array.from(set).sort();
  }, [datosCrudos]);

  const opcionesListas = useMemo(() => {
    if (!datosCrudos) return [];
    return datosCrudos.listasPrecios.filter((l) => !l.eliminado);
  }, [datosCrudos]);

  const cantidadFiltrosAvanzadosActivos = useMemo(() => {
    let n = 0;
    if (filtros.clienteId) n += 1;
    if (filtros.tipoCliente) n += 1;
    if (filtros.listaPrecioId) n += 1;
    if (filtros.plazoPago) n += 1;
    if (filtros.estadoLogistico !== 'todos') n += 1;
    if (filtros.soloFiltrosFHL) n += 1;
    if (filtros.incluirCancelados) n += 1;
    return n;
  }, [filtros]);

  const hayAlgunFiltro =
    filtros.periodo !== 'todo' ||
    cantidadFiltrosAvanzadosActivos > 0 ||
    filtros.granularidad !== 'auto';

  const scrollHaciaArriba = () => {
    if (typeof window === 'undefined') return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  const irATab = useCallback(
    (tab: TabEstadisticasId) => {
      navegarQuery({
        tab: tab === 'resumen' ? null : tab,
        ...(tab !== 'consultor' ? { filtro: null } : {}),
      });
    },
    [navegarQuery]
  );

  const handleConsultarFiltro = (codigo: string) => {
    const cod = codigo.trim().toUpperCase();
    navegarQuery({ tab: 'consultor', filtro: cod || null });
    scrollHaciaArriba();
  };

  const handleFiltrarCliente = (clienteId: string) => {
    setMostrarAvanzados(true);
    navegarQuery({ tab: null, filtro: null, cliente: clienteId || null });
    scrollHaciaArriba();
  };

  const handleExportarExcel = async () => {
    if (!resultado || exportando) return;
    setExportando(true);
    setErrorAccion(null);
    try {
      const { exportarEstadisticasGeneralExcel } = await import('@/lib/exportarEstadisticasExcel');
      await exportarEstadisticasGeneralExcel(resultado, resultado.rango.etiqueta);
    } catch (err) {
      console.error('Error exportando estadísticas:', err);
      setErrorAccion('No se pudo exportar el archivo Excel.');
    } finally {
      setExportando(false);
    }
  };

  const rangoFechasInvertido =
    filtros.periodo === 'personalizado' &&
    Boolean(filtros.fechaDesde) &&
    Boolean(filtros.fechaHasta) &&
    (filtros.fechaDesde || '') > (filtros.fechaHasta || '');

  const clienteSeleccionadoObj = useMemo(() => {
    if (!filtros.clienteId || !datosCrudos) return null;
    return datosCrudos.clientes.find((c) => c.id === filtros.clienteId) || null;
  }, [filtros.clienteId, datosCrudos]);

  if (cargando) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3">
        <div className="h-9 w-9 border-[3px] border-blue-900 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
          Procesando estadísticas del sistema...
        </p>
      </div>
    );
  }

  if (errorCarga || !datosCrudos || !resultado) {
    return (
      <div className="bg-white rounded-xl border border-red-200 p-8 text-center space-y-4 max-w-lg mx-auto my-12" role="alert">
        <h1 className="text-base font-black text-red-700">
          Error al cargar estadísticas
        </h1>
        <p className="text-xs text-slate-600">{errorCarga || 'Datos no disponibles.'}</p>
        <button
          type="button"
          onClick={cargarTodo}
          className="px-4 py-2.5 min-h-[44px] bg-blue-900 hover:bg-blue-800 text-white rounded-lg text-xs font-bold cursor-pointer"
        >
          Reintentar carga
        </button>
      </div>
    );
  }

  const tabs: { id: TabEstadisticasId; label: string; icono: React.ReactNode }[] = [
    {
      id: 'resumen',
      label: 'Resumen General',
      icono: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" />
          <rect x="14" y="3" width="7" height="7" />
          <rect x="14" y="14" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" />
        </svg>
      ),
    },
    {
      id: 'consultor',
      label: 'Consultor de Filtro',
      icono: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      ),
    },
    {
      id: 'filtros',
      label: 'Filtros & Productos',
      icono: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" />
        </svg>
      ),
    },
    {
      id: 'clientes',
      label: 'Clientes & Segmentos',
      icono: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
          <circle cx="9" cy="7" r="4" />
        </svg>
      ),
    },
    {
      id: 'cobranzas',
      label: 'Cobranzas & Velocidad',
      icono: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      ),
    },
    {
      id: 'pedidos',
      label: 'Pedidos & Logística',
      icono: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
        </svg>
      ),
    },
    {
      id: 'sistema',
      label: 'Catálogo & Sistema',
      icono: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
        </svg>
      ),
    },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = tabs[nextIdx];
      irATab(targetTab.id);
      tabRefs.current[targetTab.id]?.focus();
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-widest">
            Analítica Comercial, Financiera y Operativa
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Estadísticas del Sistema
          </h1>
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            {datosCrudos.pedidos.length} pedidos • {datosCrudos.itemsPedido.length} ítems •{' '}
            {datosCrudos.clientes.filter((c) => !c.eliminado).length} clientes •{' '}
            {datosCrudos.filtrosCatalogo.filter((f) => !f.eliminado).length} filtros
            {ultimaActualizacion ? ` • Actualizado ${ultimaActualizacion}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={cargarTodo}
            disabled={actualizando}
            className="px-3 py-2 min-h-[40px] bg-white border border-slate-300 hover:border-slate-400 text-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
              className={actualizando ? 'animate-spin' : ''}
            >
              <polyline points="23 4 23 10 17 10" />
              <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
            </svg>
            <span>{actualizando ? 'Actualizando...' : 'Actualizar'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportarExcel}
            disabled={exportando}
            className="px-4 py-2 min-h-[40px] bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>{exportando ? 'Exportando...' : 'Exportar Excel (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {errorAccion && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2"
        >
          <span>{errorAccion}</span>
          <button
            type="button"
            onClick={() => setErrorAccion(null)}
            className="text-red-900 font-bold hover:underline cursor-pointer px-2 py-1"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Barra Global de Filtros */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Pills de Período */}
          <div role="group" aria-label="Período de análisis" className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mr-1">
              Período:
            </span>
            {PERIODOS_PILLS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={filtros.periodo === p.id}
                onClick={() => navegarQuery({ periodo: p.id === 'todo' ? null : p.id })}
                className={`px-2.5 py-1.5 min-h-[36px] rounded-md text-xs font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 ${
                  filtros.periodo === p.id
                    ? 'bg-blue-900 hover:bg-blue-800 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-expanded={mostrarAvanzados}
              aria-controls="panel-filtros-avanzados"
              onClick={() => setMostrarAvanzados(!mostrarAvanzados)}
              className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                mostrarAvanzados || cantidadFiltrosAvanzadosActivos > 0
                  ? 'bg-blue-50 text-blue-900 border-blue-300'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
              </svg>
              <span>Filtros avanzados</span>
              {cantidadFiltrosAvanzadosActivos > 0 && (
                <span className="px-1.5 py-0.5 bg-blue-900 text-white rounded-full text-[11px]">
                  {cantidadFiltrosAvanzadosActivos}
                </span>
              )}
            </button>

            {hayAlgunFiltro && (
              <button
                type="button"
                onClick={() => {
                  setFiltrosAvanzados(FILTROS_ESTADISTICAS_DEFAULT);
                  navegarQuery({ periodo: null, cliente: null });
                }}
                className="px-3 py-1.5 min-h-[36px] rounded-md text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>

        {/* Rango personalizado */}
        {filtros.periodo === 'personalizado' && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <span>Desde:</span>
                <input
                  type="date"
                  value={filtros.fechaDesde || ''}
                  onChange={(e) =>
                    setFiltrosAvanzados((prev) => ({ ...prev, fechaDesde: e.target.value }))
                  }
                  className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-xs"
                />
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <span>Hasta:</span>
                <input
                  type="date"
                  value={filtros.fechaHasta || ''}
                  onChange={(e) =>
                    setFiltrosAvanzados((prev) => ({ ...prev, fechaHasta: e.target.value }))
                  }
                  className="px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-xs"
                />
              </label>
            </div>
            {rangoFechasInvertido && (
              <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-1.5 inline-block">
                La fecha &quot;Desde&quot; es posterior a &quot;Hasta&quot;: revisá el rango para obtener resultados.
              </p>
            )}
          </div>
        )}

        {/* Indicador rápido cuando hay filtro de cliente */}
        {clienteSeleccionadoObj && !mostrarAvanzados && (
          <div className="flex items-center justify-between px-3 py-2 bg-blue-50 border border-blue-200 rounded-lg text-xs">
            <span className="font-semibold text-blue-900">
              Filtrado por cliente: <strong>{clienteSeleccionadoObj.nombre}</strong>
            </span>
            <button
              type="button"
              onClick={() => navegarQuery({ cliente: null })}
              className="text-blue-900 font-bold hover:underline cursor-pointer"
            >
              Quitar filtro de cliente
            </button>
          </div>
        )}

        {/* Panel colapsable de filtros avanzados */}
        {mostrarAvanzados && (
          <div
            id="panel-filtros-avanzados"
            className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs"
          >
            <div>
              <label htmlFor="est-filtro-cliente" className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Cliente
              </label>
              <select
                id="est-filtro-cliente"
                value={filtros.clienteId}
                onChange={(e) =>
                  navegarQuery({ cliente: e.target.value || null })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="">Todos los clientes</option>
                {opcionesClientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="est-filtro-tipo" className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Tipo de Cliente
              </label>
              <select
                id="est-filtro-tipo"
                value={filtros.tipoCliente}
                onChange={(e) =>
                  setFiltrosAvanzados((prev) => ({ ...prev, tipoCliente: e.target.value }))
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="">Todos los tipos</option>
                {opcionesTipoCliente.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="est-filtro-lista" className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Lista de Precios
              </label>
              <select
                id="est-filtro-lista"
                value={filtros.listaPrecioId}
                onChange={(e) =>
                  setFiltrosAvanzados((prev) => ({ ...prev, listaPrecioId: e.target.value }))
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
              >
                <option value="">Todas las listas</option>
                {opcionesListas.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombre}
                  </option>
                ))}
                <option value="__SIN_LISTA__">Sin lista asignada</option>
              </select>
            </div>

            <div>
              <span className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                Plazo / Estado Pedido
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={filtros.plazoPago}
                  onChange={(e) =>
                    setFiltrosAvanzados((prev) => ({ ...prev, plazoPago: e.target.value }))
                  }
                  aria-label="Filtrar por plazo de pago"
                  className="px-2 py-1.5 border border-slate-300 rounded-md bg-white"
                >
                  <option value="">Plazo: Todos</option>
                  {opcionesPlazoPago.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>

                <select
                  value={filtros.estadoLogistico}
                  onChange={(e) =>
                    setFiltrosAvanzados((prev) => ({
                      ...prev,
                      estadoLogistico: e.target.value as 'todos' | EstadoPedido,
                    }))
                  }
                  aria-label="Filtrar por estado logístico"
                  className="px-2 py-1.5 border border-slate-300 rounded-md bg-white"
                >
                  <option value="todos">Estado: Todos</option>
                  <option value="pendiente">Pendiente</option>
                  <option value="confirmado">Confirmado</option>
                  <option value="entregado">Entregado</option>
                  <option value="cancelado">Cancelado</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col justify-end gap-1.5 pb-0.5">
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filtros.soloFiltrosFHL}
                  onChange={(e) =>
                    setFiltrosAvanzados((prev) => ({ ...prev, soloFiltrosFHL: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-blue-900 focus:ring-blue-600"
                />
                <span>Solo filtros FHL</span>
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filtros.incluirCancelados}
                  onChange={(e) =>
                    setFiltrosAvanzados((prev) => ({ ...prev, incluirCancelados: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-blue-900 focus:ring-blue-600"
                />
                <span>Incluir cancelados en totales</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Navegación por Pestañas */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200"
        role="tablist"
        aria-label="Secciones de estadísticas"
      >
        {tabs.map((tab, idx) => {
          const activa = tabActiva === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activa}
              aria-controls={`tabpanel-${tab.id}`}
              tabIndex={activa ? 0 : -1}
              onClick={() => irATab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`px-3.5 py-2.5 min-h-[42px] text-xs font-bold whitespace-nowrap flex items-center gap-2 transition-all border-b-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activa
                  ? 'bg-white text-blue-900 border-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border-transparent'
              }`}
            >
              <span className={activa ? 'text-blue-900' : 'text-slate-500'}>{tab.icono}</span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Contenido de Pestaña Activa */}
      <div
        role="tabpanel"
        id={`tabpanel-${tabActiva}`}
        aria-labelledby={`tab-${tabActiva}`}
        tabIndex={0}
        className="focus:outline-none"
      >
        {tabActiva === 'resumen' && (
          <TabResumen
            resultado={resultado}
            granularidad={filtros.granularidad}
            onCambiarGranularidad={(g: GranularidadTemporal) =>
              setFiltrosAvanzados((prev) => ({ ...prev, granularidad: g }))
            }
            onNavegarTab={irATab}
            onConsultarFiltro={handleConsultarFiltro}
          />
        )}

        {tabActiva === 'consultor' && (
          <TabConsultorFiltro
            datosCrudos={datosCrudos}
            filtros={filtros}
            resultado={resultado}
            codigoSeleccionado={codigoConsultado}
            onSeleccionarCodigo={(codigo: string) =>
              navegarQuery({ tab: 'consultor', filtro: codigo.trim().toUpperCase() || null })
            }
            onCambiarPeriodo={(periodo: PeriodoPreset) =>
              navegarQuery({ periodo: periodo === 'todo' ? null : periodo })
            }
          />
        )}

        {tabActiva === 'filtros' && (
          <TabFiltros resultado={resultado} onConsultarFiltro={handleConsultarFiltro} />
        )}

        {tabActiva === 'clientes' && (
          <TabClientes
            resultado={resultado}
            onFiltrarCliente={handleFiltrarCliente}
            onConsultarFiltro={handleConsultarFiltro}
          />
        )}

        {tabActiva === 'cobranzas' && (
          <TabCobranzas resultado={resultado} onFiltrarCliente={handleFiltrarCliente} />
        )}

        {tabActiva === 'pedidos' && <TabPedidos resultado={resultado} />}

        {tabActiva === 'sistema' && (
          <TabSistema resultado={resultado} onConsultarFiltro={handleConsultarFiltro} />
        )}
      </div>
    </div>
  );
}

export default function EstadisticasAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs font-semibold text-slate-600">
          Cargando panel de estadísticas...
        </div>
      }
    >
      <EstadisticasContenido />
    </Suspense>
  );
}
