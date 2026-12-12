'use client';

import Link from 'next/link';
import type { ResultadoEstadisticas } from '@/lib/estadisticas';
import {
  GraficoBarrasHorizontales,
  TarjetaKPI,
  formatearMonedaAR,
  formatearNumeroAR,
} from './GraficosSVG';

interface TabPedidosProps {
  resultado: ResultadoEstadisticas;
}

export default function TabPedidos({ resultado }: TabPedidosProps) {
  const { operacionPedidos, porEstadoLogistico, kpis } = resultado;

  const barrasMonto = operacionPedidos.bucketsMonto.map((b) => ({
    id: b.tramo,
    label: b.tramo,
    sublabel: formatearMonedaAR(b.monto),
    valor: b.cantidad,
    valorTexto: `${b.cantidad} ${b.cantidad === 1 ? 'pedido' : 'pedidos'}`,
    porcentaje: b.porcentaje,
    colorClass: 'bg-blue-900',
  }));

  const barrasUnidades = operacionPedidos.bucketsUnidades.map((b) => ({
    id: b.tramo,
    label: b.tramo,
    sublabel: formatearMonedaAR(b.monto),
    valor: b.cantidad,
    valorTexto: `${b.cantidad} ${b.cantidad === 1 ? 'pedido' : 'pedidos'}`,
    porcentaje: b.porcentaje,
    colorClass: 'bg-indigo-700',
  }));

  return (
    <div className="space-y-6">
      {/* Embudo / Estado Logístico */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {porEstadoLogistico.map((est) => {
          const acento =
            est.clave === 'entregado'
              ? 'emerald'
              : est.clave === 'confirmado'
              ? 'blue'
              : est.clave === 'pendiente'
              ? 'amber'
              : 'slate';
          return (
            <TarjetaKPI
              key={est.clave}
              titulo={`Estado: ${est.etiqueta}`}
              valor={`${est.cantidad} ${est.cantidad === 1 ? 'pedido' : 'pedidos'}`}
              subtitulo={`${est.porcentaje}% • ${formatearMonedaAR(est.monto)}`}
              acento={acento}
            />
          );
        })}
      </div>

      {/* Estadísticas de Tamaño de Pedido */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Distribución por Importe de Pedido
            </h2>
            <p className="text-xs text-slate-600">
              Mín: {formatearMonedaAR(operacionPedidos.ticketMin)} • Mediana:{' '}
              {formatearMonedaAR(operacionPedidos.ticketMediana)} • Promedio:{' '}
              {formatearMonedaAR(operacionPedidos.ticketPromedio)} • Máx:{' '}
              {formatearMonedaAR(operacionPedidos.ticketMax)}
            </p>
          </div>
          <GraficoBarrasHorizontales items={barrasMonto} />
        </div>

        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Distribución por Volumen (Unidades por Pedido)
            </h2>
            <p className="text-xs text-slate-600">
              Mín: {operacionPedidos.unidadesMin} uds • Mediana:{' '}
              {operacionPedidos.unidadesMediana} uds • Promedio:{' '}
              {operacionPedidos.unidadesPromedio} uds • Máx:{' '}
              {formatearNumeroAR(operacionPedidos.unidadesMax)} uds
            </p>
          </div>
          <GraficoBarrasHorizontales items={barrasUnidades} />
        </div>
      </div>

      {/* Alertas Operativas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Pendientes > 7 días */}
        <div className="bg-white rounded-xl border border-amber-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-amber-50/70 border-b border-amber-200 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                Alertas: Pedidos Pendientes hace +7 días ({operacionPedidos.alertasPendientesAntiguos.length})
              </h2>
              <p className="text-[11px] text-amber-900">
                Pedidos activos aún sin confirmar ni entregar
              </p>
            </div>
          </div>

          {operacionPedidos.alertasPendientesAntiguos.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-600 italic">
              Sin pedidos pendientes demorados.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {operacionPedidos.alertasPendientesAntiguos.map((al) => (
                <Link
                  key={al.pedidoId}
                  href={`/admin/pedidos/${al.pedidoId}`}
                  className="p-3.5 hover:bg-amber-50/40 flex items-center justify-between gap-3 text-xs transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-bold text-blue-900 shrink-0">
                        #{al.codigoPedido}
                      </span>
                      <span className="font-bold text-slate-800 truncate">
                        {al.clienteNombre}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-600 block">
                      Emitido: {new Date(al.fecha).toLocaleDateString('es-AR')}
                    </span>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <span className="font-black text-amber-800 block">
                      {al.diasTranscurridos} días pendiente
                    </span>
                    <span className="text-[11px] text-slate-700">
                      {formatearMonedaAR(al.total)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Entregados Impagos > 15 días */}
        <div className="bg-white rounded-xl border border-red-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-red-50/70 border-b border-red-200 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-bold text-red-900 uppercase tracking-wider">
                Alertas: Entregados Impagos hace +15 días ({operacionPedidos.alertasEntregadosImpagos.length})
              </h2>
              <p className="text-[11px] text-red-900">
                Mercadería entregada con saldo pendiente según FIFO
              </p>
            </div>
          </div>

          {operacionPedidos.alertasEntregadosImpagos.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-600 italic">
              No hay pedidos entregados con saldo vencido +15 días.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {operacionPedidos.alertasEntregadosImpagos.map((al) => (
                <Link
                  key={al.pedidoId}
                  href={`/admin/pedidos/${al.pedidoId}`}
                  className="p-3.5 hover:bg-red-50/40 flex items-center justify-between gap-3 text-xs transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-bold text-blue-900 shrink-0">
                        #{al.codigoPedido}
                      </span>
                      <span className="font-bold text-slate-800 truncate">
                        {al.clienteNombre}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-600 block">
                      {al.diasTranscurridos} días desde emisión • Total: {formatearMonedaAR(al.total)}
                    </span>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <span className="font-black text-red-700 block">
                      Resta {formatearMonedaAR(al.deudaRestante)}
                    </span>
                    <span className="text-[11px] text-slate-600">Ver cobro →</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Cancelaciones y Papelera */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Pedidos Cancelados en el Período ({operacionPedidos.pedidosCancelados.length})
            </h2>
            <p className="text-xs text-slate-600">
              Tasa de cancelación: {kpis.tasaCancelacionPct}% • Monto anulado:{' '}
              {formatearMonedaAR(kpis.montoCancelado)} • En papelera del sistema:{' '}
              {kpis.pedidosEnPapeleraCount}
            </p>
          </div>
        </div>

        {operacionPedidos.pedidosCancelados.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-600 italic">
            No hubo pedidos cancelados en el período y filtros seleccionados.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                <tr>
                  <th scope="col" className="p-3">Pedido</th>
                  <th scope="col" className="p-3">Fecha</th>
                  <th scope="col" className="p-3">Cliente</th>
                  <th scope="col" className="p-3 text-right">Monto</th>
                  <th scope="col" className="p-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {operacionPedidos.pedidosCancelados.map((p) => (
                  <tr key={p.pedidoId} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-bold text-slate-900">
                      #{p.codigoPedido}
                    </td>
                    <td className="p-3 text-slate-700">
                      {new Date(p.fecha).toLocaleDateString('es-AR')}
                    </td>
                    <td className="p-3 font-semibold text-slate-800">{p.clienteNombre}</td>
                    <td className="p-3 text-right font-mono font-bold text-slate-900">
                      {formatearMonedaAR(p.total)}
                    </td>
                    <td className="p-3 text-right">
                      <Link
                        href={`/admin/pedidos/${p.pedidoId}`}
                        className="text-blue-900 font-bold hover:underline inline-flex items-center px-2 py-1.5 min-h-[36px]"
                      >
                        Ver →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
