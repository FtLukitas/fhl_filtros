'use client';

import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  etiquetaCategoriaVelocidad,
  etiquetaMetodoPago,
  type CategoriaVelocidadPago,
  type ResultadoEstadisticas,
} from '@/lib/estadisticas';
import {
  GraficoBarrasHorizontales,
  GraficoDona,
  TarjetaKPI,
  formatearMonedaAR,
} from './GraficosSVG';

interface TabCobranzasProps {
  resultado: ResultadoEstadisticas;
  onFiltrarCliente: (clienteId: string) => void;
}

type FiltroVelocidad =
  | 'todos'
  | 'rapidos'
  | 'normal'
  | 'lentos'
  | 'con_deuda'
  | 'al_dia';

type OrdenCobranza =
  | 'mas_rapidos'
  | 'mas_lentos'
  | 'mayor_deuda'
  | 'menor_tasa'
  | 'mayor_pagado';

const COLORES_METODOS: Record<string, string> = {
  transferencia: '#1e3a8a',
  efectivo: '#059669',
  anticipo_credito: '#0284c7',
  cheque: '#d97706',
  mercadopago: '#4f46e5',
  saldo_a_favor: '#64748b',
};

function badgeCategoriaClass(cat: CategoriaVelocidadPago): string {
  switch (cat) {
    case 'inmediato':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'rapido':
      return 'bg-green-50 text-green-700 border-green-200';
    case 'normal':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'lento':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'muy_lento':
      return 'bg-red-100 text-red-800 border-red-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export default function TabCobranzas({ resultado, onFiltrarCliente }: TabCobranzasProps) {
  const [filtroVel, setFiltroVel] = useState<FiltroVelocidad>('todos');
  const [orden, setOrden] = useState<OrdenCobranza>('mas_lentos');
  const [busqueda, setBusqueda] = useState('');
  const [expandidoId, setExpandidoId] = useState<string | null>(null);

  const { kpis, cobranzas } = resultado;

  const segmentosMetodos = useMemo(
    () =>
      cobranzas.porMetodoPago.map((m) => ({
        clave: m.metodo,
        etiqueta: `${m.etiqueta} (${m.cantidad})`,
        valor: m.monto,
        valorTexto: formatearMonedaAR(m.monto),
        porcentaje: m.porcentaje,
        color: COLORES_METODOS[m.metodo] || '#64748b',
      })),
    [cobranzas.porMetodoPago]
  );

  const barrasAging = useMemo(
    () =>
      cobranzas.agingDeuda.map((a) => ({
        id: a.tramo,
        label: a.tramo,
        sublabel:
          a.tramo === 'Deuda anterior'
            ? `${a.cantidadPedidos} cliente(s) con cargo manual`
            : `${a.cantidadPedidos} pedido(s)`,
        valor: a.monto,
        valorTexto: formatearMonedaAR(a.monto),
        porcentaje: a.porcentaje,
        colorClass:
          a.tramo === '+60 días' || a.tramo === 'Deuda anterior'
            ? 'bg-red-600'
            : a.tramo === '31-60 días'
            ? 'bg-amber-600'
            : a.tramo === '16-30 días'
            ? 'bg-amber-400'
            : 'bg-blue-800',
      })),
    [cobranzas.agingDeuda]
  );

  const clientesOrdenados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtrados = cobranzas.clientesPago.filter((cp) => {
      if (q && !cp.cliente.nombre.toLowerCase().includes(q)) return false;
      if (filtroVel === 'rapidos') {
        return cp.categoriaVelocidad === 'inmediato' || cp.categoriaVelocidad === 'rapido';
      }
      if (filtroVel === 'normal') return cp.categoriaVelocidad === 'normal';
      if (filtroVel === 'lentos') {
        return cp.categoriaVelocidad === 'lento' || cp.categoriaVelocidad === 'muy_lento';
      }
      if (filtroVel === 'con_deuda') return cp.deudaActual > 0.01;
      if (filtroVel === 'al_dia') return cp.deudaActual <= 0.01;
      return true;
    });

    return [...filtrados].sort((a, b) => {
      switch (orden) {
        case 'mas_rapidos': {
          const dA = a.diasEfectivoConAbiertos ?? a.diasPromedioSaldado ?? 99999;
          const dB = b.diasEfectivoConAbiertos ?? b.diasPromedioSaldado ?? 99999;
          return dA - dB || b.totalPagado - a.totalPagado;
        }
        case 'mayor_deuda':
          return b.deudaActual - a.deudaActual || b.diasDeudaMasAntigua - a.diasDeudaMasAntigua;
        case 'menor_tasa':
          return a.tasaCobranzaPct - b.tasaCobranzaPct || b.deudaActual - a.deudaActual;
        case 'mayor_pagado':
          return b.totalPagado - a.totalPagado;
        case 'mas_lentos':
        default: {
          const dA = Math.max(a.diasEfectivoConAbiertos ?? -1, a.diasDeudaMasAntigua);
          const dB = Math.max(b.diasEfectivoConAbiertos ?? -1, b.diasDeudaMasAntigua);
          return dB - dA || b.deudaActual - a.deudaActual;
        }
      }
    });
  }, [cobranzas.clientesPago, filtroVel, orden, busqueda]);

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <TarjetaKPI
          titulo="Promedio Días Cobro"
          valor={kpis.diasPromedioCobroGlobal !== null ? `${kpis.diasPromedioCobroGlobal} días` : 'N/D'}
          subtitulo="Sobre pedidos saldados FIFO"
          acento="indigo"
        />
        <TarjetaKPI
          titulo="Mediana Días Cobro"
          valor={kpis.diasMedianaCobroGlobal !== null ? `${kpis.diasMedianaCobroGlobal} días` : 'N/D'}
          subtitulo="Valor central sin extremos"
          acento="slate"
        />
        <TarjetaKPI
          titulo="Cobrado en Período"
          valor={formatearMonedaAR(kpis.cobranzaPeriodo, 0)}
          subtitulo={`Ratio cobro/venta: ${kpis.ratioCobranzaFacturacionPct}%`}
          acento="emerald"
        />
        <TarjetaKPI
          titulo="Deuda Total Actual"
          valor={formatearMonedaAR(kpis.deudaTotalActual, 0)}
          subtitulo={`${kpis.clientesConDeudaCount} clientes deudores`}
          acento="red"
        />
        <TarjetaKPI
          titulo="Deuda Vencida >30d"
          valor={formatearMonedaAR(kpis.deudaVencidaMas30, 0)}
          subtitulo="Pedidos con +30d impagos"
          acento="red"
        />
        <TarjetaKPI
          titulo="Saldo a Favor"
          valor={formatearMonedaAR(kpis.saldoAFavorTotalActual, 0)}
          subtitulo="Crédito acumulado clientes"
          acento="blue"
        />
      </div>

      {/* Comparativa Lado a Lado: Más Rápidos vs Más Lentos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-emerald-200 shadow-xs p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-emerald-900">
                Clientes Más Rápidos en Pagar
              </h2>
              <p className="text-xs text-slate-600">
                Menor promedio de días entre pedido y cancelación FIFO (sin mora crítica)
              </p>
            </div>
            <span className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 text-[11px] font-bold uppercase shrink-0">
              Top Pagadores
            </span>
          </div>

          {cobranzas.topMasRapidos.length === 0 ? (
            <p className="text-xs text-slate-600 italic py-4">Sin pedidos saldados todavía.</p>
          ) : (
            <div className="space-y-2">
              {cobranzas.topMasRapidos.map((c, idx) => (
                <div
                  key={c.cliente.id}
                  className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-100 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/admin/clientes/${c.cliente.id}`}
                      className="font-bold text-slate-900 hover:text-emerald-800 hover:underline block truncate"
                    >
                      #{idx + 1} {c.cliente.nombre}
                    </Link>
                    <span className="text-[11px] text-slate-600">
                      {c.pedidosSaldadosCount} saldados • {c.metodoPagoPreferido ? etiquetaMetodoPago(c.metodoPagoPreferido) : '—'} • Cobrado: {formatearMonedaAR(c.totalPagado)}
                    </span>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <span className="font-black text-emerald-800 text-sm block">
                      {c.diasPromedioSaldado ?? 0} días
                    </span>
                    <span className="text-[11px] text-slate-600">
                      {c.diasMinSaldado ?? 0}–{c.diasMaxSaldado ?? 0}d
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-red-200 shadow-xs p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-red-900">
                Clientes Más Lentos / Mayor Demora
              </h2>
              <p className="text-xs text-slate-600">
                Incluye días acumulados de pedidos abiertos/impagos y deuda anterior
              </p>
            </div>
            <span className="px-2 py-1 rounded bg-red-50 text-red-800 text-[11px] font-bold uppercase shrink-0">
              Seguimiento
            </span>
          </div>

          {cobranzas.topMasLentos.length === 0 ? (
            <p className="text-xs text-slate-600 italic py-4">Sin datos para evaluar.</p>
          ) : (
            <div className="space-y-2">
              {cobranzas.topMasLentos.map((c, idx) => (
                <div
                  key={c.cliente.id}
                  className="p-2.5 rounded-lg bg-red-50/40 border border-red-100 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/admin/clientes/${c.cliente.id}`}
                      className="font-bold text-slate-900 hover:text-red-800 hover:underline block truncate"
                    >
                      #{idx + 1} {c.cliente.nombre}
                    </Link>
                    <span className="text-[11px] text-slate-600">
                      Deuda: {formatearMonedaAR(c.deudaActual)} • Cobrado: {c.tasaCobranzaPct}% • {c.pedidosImpagosCount + c.pedidosParcialesCount} ped. abiertos
                    </span>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <span className="font-black text-red-700 text-sm block">
                      {Math.max(c.diasEfectivoConAbiertos ?? 0, c.diasDeudaMasAntigua)} días
                    </span>
                    <span className="text-[11px] text-slate-600">
                      Mora máx: {c.diasDeudaMasAntigua}d
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Gráficos: Medios de Pago & Aging de Deuda */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4 overflow-hidden">
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Medios de Pago en el Período
            </h2>
            <p className="text-xs text-slate-600">
              Distribución real de fondos ingresados ({resultado.rango.etiqueta})
            </p>
          </div>
          <GraficoDona
            segmentos={segmentosMetodos}
            centroTitulo="Cobrado"
            centroValor={formatearMonedaAR(kpis.cobranzaPeriodo, 0)}
            vacioTexto="No se registraron cobranzas en el período seleccionado."
          />
        </div>

        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Antigüedad de Deuda Pendiente (Aging FIFO)
            </h2>
            <p className="text-xs text-slate-600">
              Deuda actual clasificada por días desde la emisión del pedido o saldo anterior
            </p>
          </div>
          <GraficoBarrasHorizontales items={barrasAging} />
        </div>
      </div>

      {/* Tabla Detallada de Velocidad de Pago por Cliente */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-900">
                Radiografía de Cobranza & Velocidad de Pago por Cliente ({clientesOrdenados.length})
              </h2>
              <p className="text-xs text-slate-600">
                Hacé clic en &quot;Pedidos&quot; para revisar cuántos días demoró cada pedido individual del cliente
              </p>
            </div>

            <div role="group" aria-label="Filtrar por velocidad de pago" className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'rapidos', label: 'Inmediato / Rápido' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'lentos', label: 'Lento / Crítico' },
                  { id: 'con_deuda', label: 'Con deuda' },
                  { id: 'al_dia', label: 'Al día / A favor' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filtroVel === f.id}
                  onClick={() => setFiltroVel(f.id)}
                  className={`px-2.5 py-1.5 min-h-[36px] rounded-md text-xs font-bold cursor-pointer ${
                    filtroVel === f.id
                      ? 'bg-blue-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <label htmlFor="busqueda-cobranzas-est" className="sr-only">
              Buscar cliente en cobranzas
            </label>
            <input
              id="busqueda-cobranzas-est"
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar cliente..."
              className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <select
              value={orden}
              onChange={(e) => setOrden(e.target.value as OrdenCobranza)}
              aria-label="Ordenar clientes por comportamiento de pago"
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
            >
              <option value="mas_lentos">Ordenar: Más lentos / mayor mora</option>
              <option value="mas_rapidos">Ordenar: Más rápidos en pagar</option>
              <option value="mayor_deuda">Ordenar: Mayor deuda actual</option>
              <option value="menor_tasa">Ordenar: Menor tasa de cobranza</option>
              <option value="mayor_pagado">Ordenar: Mayor monto pagado</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
              <tr>
                <th scope="col" className="p-3">Cliente</th>
                <th scope="col" className="p-3">Velocidad</th>
                <th scope="col" className="p-3 text-right">Prom. Saldado</th>
                <th scope="col" className="p-3 text-right">Prom. c/ Abiertos</th>
                <th scope="col" className="p-3 text-right">Mora Máx.</th>
                <th scope="col" className="p-3 text-center">Saldados / Total</th>
                <th scope="col" className="p-3 text-right">Total Pagado</th>
                <th scope="col" className="p-3 text-right">Deuda / Saldo</th>
                <th scope="col" className="p-3 text-right">% Cobro</th>
                <th scope="col" className="p-3 text-right">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clientesOrdenados.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-xs text-slate-600 italic">
                    No se encontraron clientes para los criterios de cobranza seleccionados.
                  </td>
                </tr>
              ) : (
                clientesOrdenados.map((cp) => {
                  const abierto = expandidoId === cp.cliente.id;
                  return (
                    <Fragment key={cp.cliente.id}>
                      <tr className="hover:bg-slate-50/80">
                        <td className="p-3">
                          <Link
                            href={`/admin/clientes/${cp.cliente.id}`}
                            className="font-bold text-slate-900 hover:text-blue-900 hover:underline block"
                          >
                            {cp.cliente.nombre}
                          </Link>
                          <span className="text-[11px] text-slate-600">
                            Plazo: {cp.cliente.plazo_pago || '—'}
                            {cp.metodoPagoPreferido
                              ? ` • ${etiquetaMetodoPago(cp.metodoPagoPreferido)}`
                              : ''}
                          </span>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`inline-block whitespace-nowrap px-2 py-0.5 rounded border text-[11px] font-bold ${badgeCategoriaClass(
                              cp.categoriaVelocidad
                            )}`}
                          >
                            {etiquetaCategoriaVelocidad(cp.categoriaVelocidad)}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-800">
                          {cp.diasPromedioSaldado !== null ? `${cp.diasPromedioSaldado}d` : '—'}
                        </td>
                        <td className="p-3 text-right font-mono font-black text-slate-900">
                          {cp.diasEfectivoConAbiertos !== null ? `${cp.diasEfectivoConAbiertos}d` : '—'}
                        </td>
                        <td className="p-3 text-right font-mono">
                          {cp.diasDeudaMasAntigua > 0 ? (
                            <span className="font-bold text-red-700">{cp.diasDeudaMasAntigua}d</span>
                          ) : (
                            <span className="text-slate-600">0d</span>
                          )}
                        </td>
                        <td className="p-3 text-center font-mono text-slate-700">
                          {cp.pedidosSaldadosCount} / {cp.pedidosActivosCount}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-emerald-700">
                          {formatearMonedaAR(cp.totalPagado)}
                        </td>
                        <td className="p-3 text-right font-mono">
                          {cp.deudaActual > 0.01 ? (
                            <span className="font-black text-red-700">
                              -{formatearMonedaAR(cp.deudaActual)}
                            </span>
                          ) : cp.saldoAFavor > 0.01 ? (
                            <span className="font-bold text-blue-900">
                              +{formatearMonedaAR(cp.saldoAFavor)}
                            </span>
                          ) : (
                            <span className="text-slate-600">$0</span>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-700">
                          {cp.tasaCobranzaPct}%
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-expanded={abierto}
                              onClick={() =>
                                setExpandidoId(abierto ? null : cp.cliente.id)
                              }
                              className="px-2.5 py-1.5 min-h-[36px] rounded bg-slate-100 hover:bg-blue-900 text-slate-700 hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              {abierto ? 'Ocultar' : `Pedidos (${cp.detallePedidosPago.length})`}
                            </button>
                            <button
                              type="button"
                              onClick={() => onFiltrarCliente(cp.cliente.id)}
                              className="px-2.5 py-1.5 min-h-[36px] rounded bg-blue-50 hover:bg-blue-100 text-blue-900 text-[11px] font-bold cursor-pointer"
                            >
                              Filtrar
                            </button>
                          </div>
                        </td>
                      </tr>

                      {abierto && (
                        <tr className="bg-slate-50/90">
                          <td colSpan={10} className="p-4">
                            {cp.detallePedidosPago.length === 0 ? (
                              <p className="text-xs text-slate-600 italic">
                                Este cliente no tiene pedidos activos (solo movimientos manuales/saldos).
                              </p>
                            ) : (
                              <div className="border border-slate-200 rounded-lg overflow-x-auto bg-white">
                                <table className="w-full text-[11px] text-left min-w-[680px]">
                                  <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[11px]">
                                    <tr>
                                      <th scope="col" className="p-2.5">Pedido</th>
                                      <th scope="col" className="p-2.5">Fecha Emisión</th>
                                      <th scope="col" className="p-2.5">Estado Pago</th>
                                      <th scope="col" className="p-2.5 text-right">Total</th>
                                      <th scope="col" className="p-2.5 text-right">Abonado FIFO</th>
                                      <th scope="col" className="p-2.5 text-right">Resta</th>
                                      <th scope="col" className="p-2.5 text-right">Fecha Saldado</th>
                                      <th scope="col" className="p-2.5 text-right">Demora / Antigüedad</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {cp.detallePedidosPago.map((dp) => (
                                      <tr key={dp.pedidoId}>
                                        <td className="p-2.5 font-mono font-bold">
                                          <Link
                                            href={`/admin/pedidos/${dp.pedidoId}`}
                                            className="text-blue-900 hover:underline"
                                          >
                                            #{dp.codigoPedido}
                                          </Link>
                                        </td>
                                        <td className="p-2.5 text-slate-700">
                                          {new Date(dp.fechaPedido).toLocaleDateString('es-AR')}
                                        </td>
                                        <td className="p-2.5">
                                          <span
                                            className={`px-1.5 py-0.5 rounded font-bold uppercase text-[11px] ${
                                              dp.estadoPago === 'saldado'
                                                ? 'bg-emerald-100 text-emerald-800'
                                                : dp.estadoPago === 'parcial'
                                                ? 'bg-amber-100 text-amber-800'
                                                : 'bg-red-100 text-red-800'
                                            }`}
                                          >
                                            {dp.estadoPago}
                                          </span>
                                        </td>
                                        <td className="p-2.5 text-right font-mono font-bold">
                                          {formatearMonedaAR(dp.total)}
                                        </td>
                                        <td className="p-2.5 text-right font-mono text-emerald-700">
                                          {formatearMonedaAR(dp.totalAbonado)}
                                        </td>
                                        <td className="p-2.5 text-right font-mono text-red-700 font-bold">
                                          {dp.deudaRestante > 0.01
                                            ? formatearMonedaAR(dp.deudaRestante)
                                            : '—'}
                                        </td>
                                        <td className="p-2.5 text-right text-slate-700">
                                          {dp.fechaSaldado
                                            ? new Date(dp.fechaSaldado).toLocaleDateString('es-AR')
                                            : 'Pendiente'}
                                        </td>
                                        <td className="p-2.5 text-right font-mono font-bold">
                                          {dp.estadoPago === 'saldado' ? (
                                            <span className="text-emerald-700">
                                              {dp.pagoAnticipado
                                                ? '0d (Anticipo)'
                                                : `${dp.diasParaSaldar ?? 0}d para saldar`}
                                            </span>
                                          ) : (
                                            <span className="text-red-700">
                                              {dp.diasImpago ?? 0}d impago
                                            </span>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
