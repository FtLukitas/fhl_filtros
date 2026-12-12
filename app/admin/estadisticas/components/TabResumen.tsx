'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { GranularidadTemporal, ResultadoEstadisticas } from '@/lib/estadisticas';
import {
  GraficoBarrasHorizontales,
  GraficoDona,
  GraficoSerieTemporal,
  TarjetaKPI,
  formatearMonedaAR,
  formatearNumeroAR,
} from './GraficosSVG';

export type TabEstadisticasId =
  | 'resumen'
  | 'consultor'
  | 'filtros'
  | 'clientes'
  | 'cobranzas'
  | 'pedidos'
  | 'sistema';

interface TabResumenProps {
  resultado: ResultadoEstadisticas;
  granularidad: GranularidadTemporal;
  onCambiarGranularidad: (g: GranularidadTemporal) => void;
  onNavegarTab: (tab: TabEstadisticasId) => void;
  onConsultarFiltro: (codigo: string) => void;
}

const COLORES_ESTADO_LOG: Record<string, string> = {
  entregado: '#047857',
  confirmado: '#1e3a8a',
  pendiente: '#d97706',
  cancelado: '#64748b',
};

const COLORES_ESTADO_PAGO: Record<string, string> = {
  saldado: '#10b981',
  parcial: '#f59e0b',
  impago: '#ef4444',
};

export default function TabResumen({
  resultado,
  granularidad,
  onCambiarGranularidad,
  onNavegarTab,
  onConsultarFiltro,
}: TabResumenProps) {
  const [modoSerie, setModoSerie] = useState<'facturacion_cobranzas' | 'pedidos' | 'unidades'>(
    'facturacion_cobranzas'
  );

  const { kpis } = resultado;

  const top5Filtros = [...resultado.rankingsFiltros]
    .filter((f) => f.unidadesVendidas > 0)
    .sort(
      (a, b) =>
        b.unidadesVendidas - a.unidadesVendidas || b.facturacionTotal - a.facturacionTotal
    )
    .slice(0, 5);
  const top5Clientes = resultado.rankingsClientes.filter((c) => c.pedidosPeriodo > 0).slice(0, 5);
  const top5Deudores = [...resultado.cobranzas.clientesPago]
    .filter((c) => c.deudaActual > 0.01)
    .sort((a, b) => b.deudaActual - a.deudaActual)
    .slice(0, 5);
  const clientesArchivadosConCompra = Math.max(
    0,
    kpis.clientesActivosPeriodo - kpis.clientesRegistradosActivos
  );

  const segmentosLog = resultado.porEstadoLogistico.map((item) => ({
    clave: item.clave,
    etiqueta: item.etiqueta,
    valor: item.cantidad,
    valorTexto: `${item.cantidad} ped.`,
    porcentaje: item.porcentaje,
    color: COLORES_ESTADO_LOG[item.clave] || '#64748b',
  }));

  const segmentosPago = resultado.porEstadoPago.map((item) => ({
    clave: item.clave,
    etiqueta: item.etiqueta,
    valor: item.cantidad,
    valorTexto: `${item.cantidad} ped.`,
    porcentaje: item.porcentaje,
    color: COLORES_ESTADO_PAGO[item.clave] || '#64748b',
  }));

  const barrasDiasSemana = resultado.distribucionDiaSemana.map((d) => ({
    id: String(d.diaIndex),
    label: d.diaNombre,
    sublabel: `${formatearNumeroAR(d.unidades)} uds`,
    valor: d.facturacion,
    valorTexto: `${d.pedidos} ped. (${formatearMonedaAR(d.facturacion)})`,
    colorClass: 'bg-blue-800',
  }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <TarjetaKPI
          titulo="Facturación del Período"
          valor={formatearMonedaAR(kpis.facturacionTotal, 0)}
          subtitulo={`${kpis.pedidosActivosCount} ${kpis.pedidosActivosCount === 1 ? 'pedido activo' : 'pedidos activos'}`}
          variacionPct={kpis.variacionFacturacionPct}
          acento="blue"
          icono={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <line x1="12" y1="1" x2="12" y2="23" />
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
          }
        />

        <TarjetaKPI
          titulo="Cobranzas Ingresadas"
          valor={formatearMonedaAR(kpis.cobranzaPeriodo, 0)}
          subtitulo={`Ratio cobro/venta: ${kpis.ratioCobranzaFacturacionPct}%`}
          variacionPct={kpis.variacionCobranzaPct}
          acento="emerald"
          onClick={() => onNavegarTab('cobranzas')}
          icono={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
              <polyline points="17 6 23 6 23 12" />
            </svg>
          }
        />

        <TarjetaKPI
          titulo="Deuda Total Actual"
          valor={formatearMonedaAR(kpis.deudaTotalActual, 0)}
          subtitulo={`${kpis.clientesConDeudaCount} clientes • Vencida >30d: ${formatearMonedaAR(kpis.deudaVencidaMas30, 0)}`}
          acento="red"
          onClick={() => onNavegarTab('cobranzas')}
          icono={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          }
        />

        <TarjetaKPI
          titulo="Velocidad de Cobro"
          valor={kpis.diasPromedioCobroGlobal !== null ? `${kpis.diasPromedioCobroGlobal} días` : 'N/D'}
          subtitulo={`Mediana: ${kpis.diasMedianaCobroGlobal !== null ? `${kpis.diasMedianaCobroGlobal} días` : 'N/D'} • Saldo a favor: ${formatearMonedaAR(kpis.saldoAFavorTotalActual, 0)}`}
          acento="indigo"
          onClick={() => onNavegarTab('cobranzas')}
          icono={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          }
        />

        <TarjetaKPI
          titulo="Ticket Promedio"
          valor={formatearMonedaAR(kpis.ticketPromedio, 0)}
          subtitulo={`${kpis.promedioUnidadesPorPedido} uds/pedido • ${kpis.pedidosCanceladosCount} ${kpis.pedidosCanceladosCount === 1 ? 'cancelado' : 'cancelados'} (${kpis.tasaCancelacionPct}%)`}
          variacionPct={kpis.variacionTicketPct}
          acento="slate"
          onClick={() => onNavegarTab('pedidos')}
          icono={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" />
              <rect x="9" y="3" width="6" height="4" rx="1" />
            </svg>
          }
        />

        <TarjetaKPI
          titulo="Unidades Vendidas"
          valor={formatearNumeroAR(kpis.unidadesVendidas)}
          subtitulo={`${kpis.codigosDistintosVendidos} códigos distintos vendidos`}
          variacionPct={kpis.variacionUnidadesPct}
          acento="blue"
          onClick={() => onNavegarTab('filtros')}
          icono={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" />
            </svg>
          }
        />

        <TarjetaKPI
          titulo="Clientes Activos"
          valor={
            clientesArchivadosConCompra > 0
              ? String(kpis.clientesActivosPeriodo)
              : `${kpis.clientesActivosPeriodo} / ${kpis.clientesRegistradosActivos}`
          }
          subtitulo={
            clientesArchivadosConCompra > 0
              ? `${kpis.clientesRegistradosActivos} vigentes + ${clientesArchivadosConCompra} archiv. • Recompra: ${kpis.tasaRecompraPct}%`
              : `Recompra: ${kpis.tasaRecompraPct}% (${kpis.clientesRecurrentesPeriodo} rec. • ${kpis.clientesNuevosPeriodo} nuevos)`
          }
          acento="slate"
          onClick={() => onNavegarTab('clientes')}
          icono={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
              <circle cx="9" cy="7" r="4" />
            </svg>
          }
        />

        <TarjetaKPI
          titulo="Rotación del Catálogo"
          valor={`${kpis.rotacionCatalogoPct}%`}
          subtitulo={`${kpis.catalogoVendidosPeriodo} vendidos • ${kpis.catalogoSinVentasPeriodo} sin movimiento`}
          acento="amber"
          onClick={() => onNavegarTab('filtros')}
          icono={
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
          }
        />
      </div>

      {/* Gráfico de Evolución Temporal */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Evolución de Ventas y Cobranzas
            </h2>
            <p className="text-xs text-slate-600">
              Comparativa cronológica ({resultado.rango.etiqueta}) • Agrupación por{' '}
              <span className="font-semibold text-slate-800">
                {resultado.granularidadUsada === 'dia' ? 'día' : resultado.granularidadUsada}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-bold" role="group" aria-label="Métrica del gráfico temporal">
              {[
                { id: 'facturacion_cobranzas', label: 'Fact. vs Cob.' },
                { id: 'pedidos', label: 'Pedidos' },
                { id: 'unidades', label: 'Unidades' },
              ].map((op) => (
                <button
                  key={op.id}
                  type="button"
                  aria-pressed={modoSerie === op.id}
                  onClick={() => setModoSerie(op.id as typeof modoSerie)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    modoSerie === op.id
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-bold" role="group" aria-label="Granularidad temporal">
              {(['auto', 'dia', 'semana', 'mes'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={granularidad === g}
                  onClick={() => onCambiarGranularidad(g)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    granularidad === g
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {g === 'dia' ? 'Día' : g === 'auto' ? 'Auto' : g === 'semana' ? 'Sem' : 'Mes'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <GraficoSerieTemporal puntos={resultado.evolucionTemporal} modo={modoSerie} />
      </div>

      {/* Fila media */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-3 overflow-hidden">
          <div>
            <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Actividad por Día de la Semana
            </h2>
            <p className="text-xs text-slate-600">Volumen de pedidos y facturación</p>
          </div>
          <GraficoBarrasHorizontales items={barrasDiasSemana} />
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-3 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Estado Logístico de Pedidos
              </h2>
              <p className="text-xs text-slate-600">Incluye cancelados del rango</p>
            </div>
            <button
              type="button"
              onClick={() => onNavegarTab('pedidos')}
              className="text-xs font-bold text-blue-900 hover:underline px-2 py-1.5 rounded cursor-pointer shrink-0 whitespace-nowrap"
            >
              Ver detalle →
            </button>
          </div>
          <GraficoDona
            layout="vertical"
            segmentos={segmentosLog}
            centroTitulo="Pedidos"
            centroValor={String(
              resultado.porEstadoLogistico.reduce((s, e) => s + e.cantidad, 0)
            )}
          />
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-3 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Estado de Cobranza FIFO
              </h2>
              <p className="text-xs text-slate-600">Sobre pedidos activos del período</p>
            </div>
            <button
              type="button"
              onClick={() => onNavegarTab('cobranzas')}
              className="text-xs font-bold text-blue-900 hover:underline px-2 py-1.5 rounded cursor-pointer shrink-0 whitespace-nowrap"
            >
              Ver cobranzas →
            </button>
          </div>
          <GraficoDona
            layout="vertical"
            segmentos={segmentosPago}
            centroTitulo="Activos"
            centroValor={String(kpis.pedidosActivosCount)}
          />
        </div>
      </div>

      {/* Fila inferior: 4 Tarjetas Top 5 */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Top 5 Filtros (Unidades)
              </h2>
              <button
                type="button"
                onClick={() => onNavegarTab('filtros')}
                className="text-xs font-bold text-blue-900 hover:underline px-2 py-1 rounded cursor-pointer shrink-0 whitespace-nowrap"
              >
                Ver todos →
              </button>
            </div>
            {top5Filtros.length === 0 ? (
              <p className="text-xs text-slate-600 italic py-4">Sin ventas en el período.</p>
            ) : (
              <div className="space-y-2">
                {top5Filtros.map((f, idx) => (
                  <button
                    key={f.codigo_fhl}
                    type="button"
                    onClick={() => onConsultarFiltro(f.codigo_fhl)}
                    className="w-full min-h-[44px] text-left p-2.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-xs text-blue-900 block">
                        #{idx + 1} {f.codigo_fhl}
                      </span>
                      <span className="text-[11px] text-slate-600 block truncate">
                        {f.clientesUnicosCount} {f.clientesUnicosCount === 1 ? 'cliente' : 'clientes'} • {f.pedidosCount} ped.
                      </span>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <span className="text-xs font-bold text-slate-900 block">
                        {formatearNumeroAR(f.unidadesVendidas)} uds
                      </span>
                      <span className="text-[11px] text-slate-600">
                        {formatearMonedaAR(f.facturacionTotal)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Top 5 Clientes (Compra)
              </h2>
              <button
                type="button"
                onClick={() => onNavegarTab('clientes')}
                className="text-xs font-bold text-blue-900 hover:underline px-2 py-1 rounded cursor-pointer shrink-0 whitespace-nowrap"
              >
                Ver todos →
              </button>
            </div>
            {top5Clientes.length === 0 ? (
              <p className="text-xs text-slate-600 italic py-4">Sin compras en el período.</p>
            ) : (
              <div className="space-y-2">
                {top5Clientes.map((c, idx) => (
                  <Link
                    key={c.cliente.id}
                    href={`/admin/clientes/${c.cliente.id}`}
                    className="min-h-[44px] p-2.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors flex items-center justify-between"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="font-bold text-xs text-slate-900 block truncate">
                        #{idx + 1} {c.cliente.nombre}
                      </span>
                      <span className="text-[11px] text-slate-600 block">
                        {c.pedidosPeriodo} ped. • {formatearNumeroAR(c.unidadesPeriodo)} uds
                      </span>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <span className="text-xs font-bold text-blue-900 block">
                        {formatearMonedaAR(c.facturacionPeriodo)}
                      </span>
                      <span className="text-[11px] text-slate-600">{c.participacionPct}%</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Mayor Deuda Actual
              </h2>
              <button
                type="button"
                onClick={() => onNavegarTab('cobranzas')}
                className="text-xs font-bold text-red-700 hover:underline px-2 py-1 rounded cursor-pointer shrink-0 whitespace-nowrap"
              >
                Ver cobranzas →
              </button>
            </div>
            {top5Deudores.length === 0 ? (
              <p className="text-xs text-slate-600 italic py-4">Sin clientes con deuda pendiente.</p>
            ) : (
              <div className="space-y-2">
                {top5Deudores.map((c) => (
                  <Link
                    key={c.cliente.id}
                    href={`/admin/clientes/${c.cliente.id}`}
                    className="min-h-[44px] p-2.5 rounded-lg bg-red-50/40 hover:bg-red-50 border border-red-200 transition-colors flex items-center justify-between"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="font-bold text-xs text-slate-900 block truncate">
                        {c.cliente.nombre}
                      </span>
                      <span className="text-[11px] text-slate-600 block">
                        Mora máx: {c.diasDeudaMasAntigua} días
                      </span>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <span className="text-xs font-bold text-red-700 block">
                        {formatearMonedaAR(c.deudaActual)}
                      </span>
                      <span className="text-[11px] text-slate-600">Cob: {c.tasaCobranzaPct}%</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Velocidad de Pago
            </h2>
            <button
              type="button"
              onClick={() => onNavegarTab('cobranzas')}
              className="text-xs font-bold text-blue-900 hover:underline px-2 py-1 rounded cursor-pointer shrink-0 whitespace-nowrap"
            >
              Ver ranking →
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
              Más rápidos (prom. saldado)
            </p>
            {resultado.cobranzas.topMasRapidos.slice(0, 3).map((c) => (
              <div
                key={`rap-${c.cliente.id}`}
                className="flex items-center justify-between text-xs bg-emerald-50/60 border border-emerald-200 rounded-md px-2.5 py-1.5"
              >
                <span className="font-semibold text-slate-800 truncate pr-2">
                  {c.cliente.nombre}
                </span>
                <span className="font-mono font-bold text-emerald-800 shrink-0">
                  {c.diasPromedioSaldado ?? 0}d
                </span>
              </div>
            ))}
            {resultado.cobranzas.topMasRapidos.length === 0 && (
              <p className="text-xs text-slate-600 italic">Sin historial saldado.</p>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <p className="text-[11px] font-bold text-red-700 uppercase tracking-wider">
              Más lentos / Mayor demora
            </p>
            {resultado.cobranzas.topMasLentos.slice(0, 3).map((c) => (
              <div
                key={`len-${c.cliente.id}`}
                className="flex items-center justify-between text-xs bg-red-50/50 border border-red-200 rounded-md px-2.5 py-1.5"
              >
                <span className="font-semibold text-slate-800 truncate pr-2">
                  {c.cliente.nombre}
                </span>
                <span className="font-mono font-bold text-red-700 shrink-0">
                  {Math.max(c.diasEfectivoConAbiertos ?? 0, c.diasDeudaMasAntigua)}d
                </span>
              </div>
            ))}
            {resultado.cobranzas.topMasLentos.length === 0 && (
              <p className="text-xs text-slate-600 italic">Sin demoras registradas.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
