'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  consultarDetalleFiltro,
  type DatosCrudosEstadisticas,
  type FiltrosEstadisticas,
  type PeriodoPreset,
  type ResultadoEstadisticas,
} from '@/lib/estadisticas';
import {
  GraficoSerieTemporal,
  TarjetaKPI,
  formatearMonedaAR,
  formatearNumeroAR,
  limpiarTextoAplicacion,
} from './GraficosSVG';

interface TabConsultorFiltroProps {
  datosCrudos: DatosCrudosEstadisticas;
  filtros: FiltrosEstadisticas;
  resultado: ResultadoEstadisticas;
  codigoSeleccionado: string;
  onSeleccionarCodigo: (codigo: string) => void;
  onCambiarPeriodo: (periodo: PeriodoPreset) => void;
}

type OrdenClientesFiltro = 'unidades' | 'facturacion' | 'pedidos' | 'reciente';

export default function TabConsultorFiltro({
  datosCrudos,
  filtros,
  resultado,
  codigoSeleccionado,
  onSeleccionarCodigo,
  onCambiarPeriodo,
}: TabConsultorFiltroProps) {
  const [busquedaCodigo, setBusquedaCodigo] = useState('');
  const [ordenClientes, setOrdenClientes] = useState<OrdenClientesFiltro>('unidades');
  const [exportando, setExportando] = useState(false);

  const topAccesosRapidos = useMemo(
    () => resultado.rankingsFiltros.filter((f) => f.unidadesVendidas > 0).slice(0, 12),
    [resultado.rankingsFiltros]
  );

  const opcionesAutocompletar = useMemo(() => {
    const q = busquedaCodigo.trim().toUpperCase();
    const base = resultado.rankingsFiltros;
    if (!q) return base.slice(0, 20);
    return base
      .filter(
        (f) =>
          f.codigo_fhl.toUpperCase().includes(q) ||
          (f.descripcion || '').toUpperCase().includes(q) ||
          (f.equivalencias || '').toUpperCase().includes(q)
      )
      .slice(0, 25);
  }, [busquedaCodigo, resultado.rankingsFiltros]);

  const detalle = useMemo(() => {
    if (!codigoSeleccionado.trim()) return null;
    return consultarDetalleFiltro(datosCrudos, filtros, codigoSeleccionado);
  }, [datosCrudos, filtros, codigoSeleccionado]);

  const clientesOrdenados = useMemo(() => {
    if (!detalle) return [];
    const arr = [...detalle.clientesCompradores];
    switch (ordenClientes) {
      case 'facturacion':
        return arr.sort((a, b) => b.facturacion - a.facturacion);
      case 'pedidos':
        return arr.sort((a, b) => b.pedidosCount - a.pedidosCount || b.unidades - a.unidades);
      case 'reciente':
        return arr.sort((a, b) => new Date(b.ultimaFecha).getTime() - new Date(a.ultimaFecha).getTime());
      case 'unidades':
      default:
        return arr.sort((a, b) => b.unidades - a.unidades || b.facturacion - a.facturacion);
    }
  }, [detalle, ordenClientes]);

  const seleccionar = (codigo: string) => {
    onSeleccionarCodigo(codigo);
    setBusquedaCodigo('');
  };

  const handleExportar = async () => {
    if (!detalle) return;
    setExportando(true);
    try {
      const { exportarConsultaFiltroExcel } = await import('@/lib/exportarEstadisticasExcel');
      await exportarConsultaFiltroExcel(detalle, resultado.rango.etiqueta);
    } finally {
      setExportando(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Consultor por Filtro: ¿Quién pidió este filtro?
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Buscá cualquier código FHL o artículo manual para ver exactamente qué clientes lo pidieron, cuántas unidades y en qué pedidos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Ventana rápida de consulta">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mr-1">
              Ventana rápida:
            </span>
            {(
              [
                { id: 'esta_semana', label: 'Esta semana' },
                { id: 'este_mes', label: 'Este mes' },
                { id: 'este_anio', label: 'Este año' },
                { id: 'todo', label: 'Todo' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={filtros.periodo === p.id}
                onClick={() => onCambiarPeriodo(p.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  filtros.periodo === p.id
                    ? 'bg-blue-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <label htmlFor="consultor-buscar-codigo" className="sr-only">
                Buscar código de filtro, equivalencia o aplicación
              </label>
              <input
                id="consultor-buscar-codigo"
                type="text"
                value={busquedaCodigo}
                onChange={(e) => setBusquedaCodigo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && busquedaCodigo.trim()) {
                    e.preventDefault();
                    const qNorm = busquedaCodigo.trim().toUpperCase();
                    const coincidenciaExacta = opcionesAutocompletar.find(
                      (op) => op.codigo_fhl.toUpperCase() === qNorm
                    );
                    const destino = coincidenciaExacta?.codigo_fhl || opcionesAutocompletar[0]?.codigo_fhl || qNorm;
                    seleccionar(destino);
                  }
                }}
                placeholder="Escribí un código de filtro (ej: FHL-206, 304, WEGA) o aplicación..."
                className="w-full pl-9 pr-4 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                className="absolute left-3 top-3 text-slate-500"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </div>

            {codigoSeleccionado && (
              <button
                type="button"
                onClick={() => onSeleccionarCodigo('')}
                className="min-h-[42px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                Limpiar selección
              </button>
            )}
          </div>

          {busquedaCodigo.trim().length > 0 && (
            <div className="mt-2 bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto divide-y divide-slate-100">
              {opcionesAutocompletar.length === 0 ? (
                <button
                  type="button"
                  onClick={() => seleccionar(busquedaCodigo.trim().toUpperCase())}
                  className="w-full min-h-[44px] text-left px-4 py-2.5 text-xs text-slate-700 hover:bg-blue-50 cursor-pointer"
                >
                  Consultar código exacto:{' '}
                  <span className="font-mono font-bold text-blue-900">
                    {busquedaCodigo.trim().toUpperCase()}
                  </span>
                </button>
              ) : (
                opcionesAutocompletar.map((item) => (
                  <button
                    key={item.codigo_fhl}
                    type="button"
                    onClick={() => seleccionar(item.codigo_fhl)}
                    className="w-full min-h-[44px] text-left px-4 py-2.5 hover:bg-blue-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="min-w-0">
                      <span className="font-mono font-bold text-xs text-blue-900 mr-2">
                        {item.codigo_fhl}
                      </span>
                      <span className="text-xs text-slate-600 truncate">
                        {limpiarTextoAplicacion(item.descripcion, true) || item.equivalencias || (item.enCatalogo ? 'En catálogo' : 'Ítem manual')}
                      </span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-slate-700 shrink-0">
                      {formatearNumeroAR(item.unidadesVendidas)} uds • {item.clientesUnicosCount} cli.
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
            Filtros más pedidos en {resultado.rango.etiqueta}:
          </span>
          {topAccesosRapidos.length === 0 ? (
            <p className="text-xs text-slate-600 italic">No hay filtros vendidos en este período.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {topAccesosRapidos.map((f) => {
                const activo = codigoSeleccionado.toUpperCase() === f.codigo_fhl;
                return (
                  <button
                    key={f.codigo_fhl}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => seleccionar(f.codigo_fhl)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-all cursor-pointer ${
                      activo
                        ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-blue-400 hover:text-blue-900'
                    }`}
                  >
                    {f.codigo_fhl}{' '}
                    <span className={activo ? 'text-blue-200' : 'text-slate-600'}>
                      ({f.unidadesVendidas})
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {!detalle && (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <p className="text-sm font-bold text-slate-800">
            Seleccioná o buscá un código de filtro arriba para ver su radiografía completa
          </p>
          <p className="text-xs text-slate-600">
            Vas a ver quién lo compró, cuántas unidades pidió cada cliente, evolución de demanda, vehículos compatibles y todos los pedidos asociados.
          </p>
        </div>
      )}

      {detalle && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-xl font-bold font-mono text-blue-900">
                  {detalle.codigo_fhl}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                    detalle.infoCatalogo
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {detalle.infoCatalogo ? 'En Catálogo' : 'Ítem fuera de catálogo'}
                </span>
                {detalle.marcasCompatibles.slice(0, 6).map((m) => (
                  <span
                    key={m}
                    className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold"
                  >
                    {m}
                  </span>
                ))}
                {detalle.marcasCompatibles.length > 6 && (
                  <span className="text-[11px] text-slate-600 font-semibold">
                    +{detalle.marcasCompatibles.length - 6} marcas
                  </span>
                )}
              </div>

              {(() => {
                const aplicacionLimpia = limpiarTextoAplicacion(
                  detalle.infoCatalogo?.descripcion_aplicacion,
                  false
                );
                if (!aplicacionLimpia) return null;
                return (
                  <div className="text-xs text-slate-700 font-medium max-h-28 overflow-y-auto whitespace-pre-line bg-slate-50/70 rounded-md px-3 py-2 border border-slate-100">
                    <span className="font-bold text-slate-800">Aplicación:</span>{' '}
                    {aplicacionLimpia}
                  </div>
                );
              })()}
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                {detalle.infoCatalogo?.dimensiones && (
                  <span>Dimensiones: {detalle.infoCatalogo.dimensiones}</span>
                )}
                {detalle.infoCatalogo?.equivalencias && (
                  <span>Equivalencias: {detalle.infoCatalogo.equivalencias}</span>
                )}
                {typeof detalle.infoCatalogo?.precio === 'number' && (
                  <span className="font-mono font-semibold text-slate-800">
                    Precio base catálogo: {formatearMonedaAR(detalle.infoCatalogo.precio)}
                  </span>
                )}
                <span>
                  Aplicaciones vehiculares registradas: {detalle.vehiculosCompatibles.length}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportar}
              disabled={exportando}
              className="min-h-[40px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-2 self-start lg:self-auto cursor-pointer shrink-0"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>{exportando ? 'Exportando...' : `Exportar Excel de ${detalle.codigo_fhl}`}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <TarjetaKPI
              compacto
              titulo="Unidades Pedidas"
              valor={formatearNumeroAR(detalle.resumen.unidadesTotales)}
              subtitulo={`En ${resultado.rango.etiqueta}`}
              acento="blue"
            />
            <TarjetaKPI
              compacto
              titulo="Facturación Generada"
              valor={formatearMonedaAR(detalle.resumen.facturacionTotal, 0)}
              subtitulo={`${detalle.resumen.participacionSobreVentasFiltroPct}% de las ventas`}
              acento="emerald"
            />
            <TarjetaKPI
              compacto
              titulo="Clientes Distintos"
              valor={String(detalle.resumen.clientesUnicosCount)}
              subtitulo="Compradores únicos"
              acento="indigo"
            />
            <TarjetaKPI
              compacto
              titulo="Pedidos con el Filtro"
              valor={String(detalle.resumen.pedidosCount)}
              subtitulo="Órdenes registradas"
              acento="slate"
            />
            <TarjetaKPI
              compacto
              titulo="Precio Prom. Vendido"
              valor={formatearMonedaAR(detalle.resumen.precioPromedio, 0)}
              subtitulo={
                detalle.resumen.precioMin > 0
                  ? `Rango: ${formatearMonedaAR(detalle.resumen.precioMin)} - ${formatearMonedaAR(detalle.resumen.precioMax)}`
                  : 'Sin ventas'
              }
              acento="slate"
            />
            <TarjetaKPI
              compacto
              titulo="Última Venta"
              valor={
                detalle.resumen.ultimaVentaFecha
                  ? new Date(detalle.resumen.ultimaVentaFecha).toLocaleDateString('es-AR')
                  : 'Sin ventas'
              }
              subtitulo="En el rango actual"
              acento="amber"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-3">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Demanda Temporal de {detalle.codigo_fhl} (Unidades)
            </h3>
            <GraficoSerieTemporal
              puntos={detalle.evolucion}
              modo="unidades"
              altura={220}
              vacioTexto={`No se registraron ventas de ${detalle.codigo_fhl} en ${resultado.rango.etiqueta}.`}
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Clientes que pidieron {detalle.codigo_fhl} ({clientesOrdenados.length})
                </h3>
                <p className="text-xs text-slate-600">
                  Desglose por comprador dentro de {resultado.rango.etiqueta}
                </p>
              </div>
              <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold" role="group" aria-label="Ordenar compradores">
                {(
                  [
                    { id: 'unidades', label: 'Más unidades' },
                    { id: 'facturacion', label: 'Mayor monto' },
                    { id: 'pedidos', label: 'Más pedidos' },
                    { id: 'reciente', label: 'Más reciente' },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={ordenClientes === o.id}
                    onClick={() => setOrdenClientes(o.id)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-md cursor-pointer ${
                      ordenClientes === o.id
                        ? 'bg-blue-900 text-white'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {clientesOrdenados.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-600 italic">
                Ningún cliente pidió {detalle.codigo_fhl} en el período y filtros seleccionados.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                    <tr>
                      <th scope="col" className="p-3">#</th>
                      <th scope="col" className="p-3">Cliente</th>
                      <th scope="col" className="p-3 text-right">Unidades</th>
                      <th scope="col" className="p-3 text-right">% Part.</th>
                      <th scope="col" className="p-3 text-center">Pedidos</th>
                      <th scope="col" className="p-3 text-right">Facturación</th>
                      <th scope="col" className="p-3 text-right">Precio Prom.</th>
                      <th scope="col" className="p-3">Último Pedido</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {clientesOrdenados.map((c, idx) => (
                      <tr key={c.clienteId} className="hover:bg-slate-50/80">
                        <td className="p-3 font-mono text-slate-600 font-bold">{idx + 1}</td>
                        <td className="p-3">
                          <Link
                            href={`/admin/clientes/${c.clienteId}`}
                            className="font-bold text-blue-900 hover:underline block"
                          >
                            {c.clienteNombre}
                          </Link>
                          <span className="text-[11px] text-slate-600">
                            {c.cliente?.tipo_cliente || '—'}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">
                          {formatearNumeroAR(c.unidades)}
                        </td>
                        <td className="p-3 text-right font-mono text-slate-700">
                          {c.participacionPct}%
                        </td>
                        <td className="p-3 text-center font-mono font-bold text-slate-800">
                          {c.pedidosCount}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">
                          {formatearMonedaAR(c.facturacion)}
                        </td>
                        <td className="p-3 text-right font-mono text-slate-700">
                          {formatearMonedaAR(c.precioPromedio)}
                        </td>
                        <td className="p-3">
                          <Link
                            href={`/admin/pedidos/${c.ultimoPedidoId}`}
                            className="font-mono font-bold text-blue-900 hover:underline block"
                          >
                            #{c.ultimoPedidoCodigo}
                          </Link>
                          <span className="text-[11px] text-slate-600">
                            {new Date(c.ultimaFecha).toLocaleDateString('es-AR')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Historial de Pedidos con {detalle.codigo_fhl} ({detalle.historialPedidos.length})
              </h3>
            </div>
            {detalle.historialPedidos.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-600 italic">
                Sin pedidos para mostrar.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                    <tr>
                      <th scope="col" className="p-3">Pedido</th>
                      <th scope="col" className="p-3">Fecha</th>
                      <th scope="col" className="p-3">Cliente</th>
                      <th scope="col" className="p-3">Estado</th>
                      <th scope="col" className="p-3 text-right">Cantidad</th>
                      <th scope="col" className="p-3 text-right">Precio Unit.</th>
                      <th scope="col" className="p-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detalle.historialPedidos.map((hp, idx) => (
                      <tr key={`${hp.pedidoId}-${idx}`} className="hover:bg-slate-50/80">
                        <td className="p-3 font-mono font-bold">
                          <Link
                            href={`/admin/pedidos/${hp.pedidoId}`}
                            className="text-blue-900 hover:underline"
                          >
                            #{hp.codigoPedido}
                          </Link>
                        </td>
                        <td className="p-3 text-slate-700">
                          {new Date(hp.fecha).toLocaleDateString('es-AR')}
                        </td>
                        <td className="p-3 font-semibold text-slate-900">{hp.clienteNombre}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-bold uppercase">
                            {hp.estado}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">
                          {hp.cantidad}
                        </td>
                        <td className="p-3 text-right font-mono text-slate-700">
                          {formatearMonedaAR(hp.precioUnitario)}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">
                          {formatearMonedaAR(hp.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
