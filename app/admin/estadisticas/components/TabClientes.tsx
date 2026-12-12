'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { etiquetaCategoriaVelocidad, type ResultadoEstadisticas } from '@/lib/estadisticas';
import {
  GraficoBarrasHorizontales,
  TarjetaKPI,
  formatearMonedaAR,
  formatearNumeroAR,
} from './GraficosSVG';

interface TabClientesProps {
  resultado: ResultadoEstadisticas;
  onFiltrarCliente: (clienteId: string) => void;
  onConsultarFiltro: (codigo: string) => void;
}

type PresetCliente =
  | 'mas_compran'
  | 'mas_unidades'
  | 'mas_frecuentes'
  | 'mayor_ticket'
  | 'menos_compran'
  | 'inactivos';

type TipoSegmento = 'tipo' | 'lista' | 'plazo' | 'iva' | 'provincia';

export default function TabClientes({
  resultado,
  onFiltrarCliente,
  onConsultarFiltro,
}: TabClientesProps) {
  const [preset, setPreset] = useState<PresetCliente>('mas_compran');
  const [busqueda, setBusqueda] = useState('');
  const [segmentoActivo, setSegmentoActivo] = useState<TipoSegmento>('tipo');

  const clientesConCompras = useMemo(
    () => resultado.rankingsClientes.filter((c) => c.pedidosPeriodo > 0),
    [resultado.rankingsClientes]
  );

  const clientesInactivos = useMemo(
    () => resultado.rankingsClientes.filter((c) => c.pedidosPeriodo === 0),
    [resultado.rankingsClientes]
  );

  const frecuenciaPromedioCartera = useMemo(() => {
    const vals = resultado.rankingsClientes
      .map((c) => c.frecuenciaPromedioDias)
      .filter((v): v is number => v !== null);
    if (vals.length === 0) return null;
    return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
  }, [resultado.rankingsClientes]);

  const top15Barras = useMemo(
    () =>
      clientesConCompras.slice(0, 15).map((c) => ({
        id: c.cliente.id,
        label: c.cliente.nombre,
        sublabel: `${c.pedidosPeriodo} ped. • ${c.listaPrecioNombre}`,
        badge: c.cliente.tipo_cliente || undefined,
        valor: c.facturacionPeriodo,
        valorTexto: formatearMonedaAR(c.facturacionPeriodo),
        porcentaje: c.participacionPct,
        colorClass: 'bg-blue-900',
      })),
    [clientesConCompras]
  );

  const filasSegmento = useMemo(() => {
    switch (segmentoActivo) {
      case 'lista':
        return resultado.segmentacionClientes.porListaPrecio;
      case 'plazo':
        return resultado.segmentacionClientes.porPlazoPago;
      case 'iva':
        return resultado.segmentacionClientes.porCondicionIva;
      case 'provincia':
        return resultado.segmentacionClientes.porProvincia;
      case 'tipo':
      default:
        return resultado.segmentacionClientes.porTipoCliente;
    }
  }, [resultado.segmentacionClientes, segmentoActivo]);

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    let base = resultado.rankingsClientes.filter((c) => {
      if (!q) return true;
      return (
        c.cliente.nombre.toLowerCase().includes(q) ||
        (c.cliente.cuit || '').toLowerCase().includes(q) ||
        (c.cliente.ciudad || '').toLowerCase().includes(q) ||
        c.listaPrecioNombre.toLowerCase().includes(q)
      );
    });

    if (preset === 'inactivos') {
      base = base.filter((c) => c.pedidosPeriodo === 0);
    } else if (preset === 'menos_compran') {
      base = base.filter((c) => c.pedidosPeriodo > 0);
    }

    return [...base].sort((a, b) => {
      switch (preset) {
        case 'mas_unidades':
          return b.unidadesPeriodo - a.unidadesPeriodo || b.facturacionPeriodo - a.facturacionPeriodo;
        case 'mas_frecuentes':
          return b.pedidosPeriodo - a.pedidosPeriodo || b.facturacionPeriodo - a.facturacionPeriodo;
        case 'mayor_ticket':
          return b.ticketPromedio - a.ticketPromedio;
        case 'menos_compran':
          return a.facturacionPeriodo - b.facturacionPeriodo || a.unidadesPeriodo - b.unidadesPeriodo;
        case 'inactivos':
          return (b.diasDesdeUltimaCompra ?? 9999) - (a.diasDesdeUltimaCompra ?? 9999);
        case 'mas_compran':
        default:
          return b.facturacionPeriodo - a.facturacionPeriodo || b.unidadesPeriodo - a.unidadesPeriodo;
      }
    });
  }, [resultado.rankingsClientes, busqueda, preset]);

  return (
    <div className="space-y-6">
      {/* KPIs de Cartera */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <TarjetaKPI
          compacto
          titulo="Compradores Activos"
          valor={String(clientesConCompras.length)}
          subtitulo={`De ${resultado.rankingsClientes.length} clientes filtrados`}
          acento="blue"
        />
        <TarjetaKPI
          compacto
          titulo="Ticket Promedio"
          valor={formatearMonedaAR(resultado.kpis.ticketPromedio, 0)}
          subtitulo="Por pedido del período"
          acento="slate"
        />
        <TarjetaKPI
          compacto
          titulo="Frecuencia de Recompra"
          valor={frecuenciaPromedioCartera !== null ? `Cada ${frecuenciaPromedioCartera}d` : 'N/D'}
          subtitulo={`Tasa recompra: ${resultado.kpis.tasaRecompraPct}%`}
          acento="indigo"
        />
        <TarjetaKPI
          compacto
          titulo="Concentración Top 5"
          valor={`${resultado.concentracionTop5Pct}%`}
          subtitulo="De la facturación en 5 clientes"
          acento="amber"
        />
        <TarjetaKPI
          compacto
          titulo="Inactivos en Período"
          valor={String(clientesInactivos.length)}
          subtitulo="Sin compras en el rango"
          acento="red"
          onClick={() => setPreset('inactivos')}
        />
      </div>

      {/* Top 15 Clientes + Segmentación */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Top 15 Clientes por Facturación
            </h2>
            <p className="text-xs text-slate-600">
              Hacé clic en un cliente para filtrar todo el panel por sus compras
            </p>
          </div>
          <GraficoBarrasHorizontales
            items={top15Barras}
            onSelect={(cid) => onFiltrarCliente(cid)}
            vacioTexto="Ningún cliente registró compras en este período."
          />
        </div>

        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-slate-900">
                Segmentación de Cartera
              </h2>
              <p className="text-xs text-slate-600">Participación por atributo comercial</p>
            </div>
            <div
              role="group"
              aria-label="Atributo de segmentación"
              className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-bold"
            >
              {(
                [
                  { id: 'tipo', label: 'Tipo' },
                  { id: 'lista', label: 'Lista' },
                  { id: 'plazo', label: 'Plazo' },
                  { id: 'iva', label: 'IVA' },
                  { id: 'provincia', label: 'Provincia' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={segmentoActivo === s.id}
                  onClick={() => setSegmentoActivo(s.id)}
                  className={`px-2.5 py-1.5 min-h-[34px] rounded-md cursor-pointer transition-colors ${
                    segmentoActivo === s.id
                      ? 'bg-blue-900 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                <tr>
                  <th scope="col" className="p-2.5">Segmento</th>
                  <th scope="col" className="p-2.5 text-center">Clientes</th>
                  <th scope="col" className="p-2.5 text-center">Pedidos</th>
                  <th scope="col" className="p-2.5 text-right">Unidades</th>
                  <th scope="col" className="p-2.5 text-right">Facturación</th>
                  <th scope="col" className="p-2.5 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filasSegmento.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-xs text-slate-600 italic">
                      Sin datos de segmentación para el período y filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  filasSegmento.map((seg) => (
                    <tr key={seg.etiqueta} className="hover:bg-slate-50">
                      <td className="p-2.5 font-bold text-slate-900">{seg.etiqueta}</td>
                      <td className="p-2.5 text-center font-mono text-slate-700">
                        {seg.clientesCount}
                      </td>
                      <td className="p-2.5 text-center font-mono text-slate-700">
                        {seg.pedidosCount}
                      </td>
                      <td className="p-2.5 text-right font-mono text-slate-700">
                        {formatearNumeroAR(seg.unidades)}
                      </td>
                      <td className="p-2.5 text-right font-mono font-black text-slate-900">
                        {formatearMonedaAR(seg.facturacion)}
                      </td>
                      <td className="p-2.5 text-right font-mono text-slate-600">
                        {seg.participacionPct}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Tabla Completa de Clientes */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-900">
                Detalle Completo por Cliente ({clientesFiltrados.length})
              </h2>
              <p className="text-xs text-slate-600">
                Compará quién compra más o menos, su filtro favorito, frecuencia y saldo actual
              </p>
            </div>
            <div role="group" aria-label="Ordenar o filtrar clientes" className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'mas_compran', label: 'Más compran ($)' },
                  { id: 'mas_unidades', label: 'Más unidades' },
                  { id: 'mas_frecuentes', label: 'Más frecuentes' },
                  { id: 'mayor_ticket', label: 'Mayor ticket' },
                  { id: 'menos_compran', label: 'Menos compran' },
                  { id: 'inactivos', label: 'Inactivos (0)' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={preset === p.id}
                  onClick={() => setPreset(p.id)}
                  className={`px-2.5 py-1.5 min-h-[36px] rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    preset === p.id
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="busqueda-clientes-est" className="sr-only">
              Buscar cliente por nombre, CUIT, ciudad o lista de precios
            </label>
            <input
              id="busqueda-clientes-est"
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar cliente por nombre, CUIT, ciudad o lista de precios..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px] sticky top-0 z-10">
              <tr>
                <th scope="col" className="p-3">#</th>
                <th scope="col" className="p-3">Cliente</th>
                <th scope="col" className="p-3 text-center">Pedidos</th>
                <th scope="col" className="p-3 text-right">Unidades</th>
                <th scope="col" className="p-3 text-right">Facturación</th>
                <th scope="col" className="p-3 text-right">Ticket Prom.</th>
                <th scope="col" className="p-3">Filtro Favorito</th>
                <th scope="col" className="p-3">Última Compra</th>
                <th scope="col" className="p-3 text-right">Saldo / Deuda</th>
                <th scope="col" className="p-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clientesFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-600 italic">
                    No se encontraron clientes para este filtro.
                  </td>
                </tr>
              ) : (
                clientesFiltrados.map((c, idx) => (
                  <tr key={c.cliente.id} className="hover:bg-slate-50/80">
                    <td className="p-3 font-mono text-slate-600 font-bold">{idx + 1}</td>
                    <td className="p-3">
                      <Link
                        href={`/admin/clientes/${c.cliente.id}`}
                        className="font-bold text-slate-900 hover:text-blue-900 hover:underline block"
                      >
                        {c.cliente.nombre}
                      </Link>
                      <span className="text-[11px] text-slate-600">
                        {c.cliente.tipo_cliente || '—'} • {c.listaPrecioNombre}
                      </span>
                    </td>
                    <td className="p-3 text-center font-mono whitespace-nowrap">
                      <span className="font-bold text-slate-900">{c.pedidosPeriodo}</span>
                      <span className="text-[11px] text-slate-600 block whitespace-nowrap">
                        ({c.pedidosHistoricos} hist.)
                      </span>
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-800">
                      {formatearNumeroAR(c.unidadesPeriodo)}
                    </td>
                    <td className="p-3 text-right font-mono font-black text-slate-900">
                      {formatearMonedaAR(c.facturacionPeriodo)}
                      <span className="text-[11px] font-normal text-slate-600 block">
                        {c.participacionPct}%
                      </span>
                    </td>
                    <td className="p-3 text-right font-mono text-slate-700">
                      {c.ticketPromedio > 0 ? formatearMonedaAR(c.ticketPromedio) : '—'}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      {c.filtroFavorito ? (
                        <button
                          type="button"
                          onClick={() => onConsultarFiltro(c.filtroFavorito!.codigo_fhl)}
                          className="font-mono font-bold text-blue-900 hover:underline cursor-pointer min-h-[34px] inline-flex items-center whitespace-nowrap"
                        >
                          {c.filtroFavorito.codigo_fhl}{' '}
                          <span className="text-slate-600 font-normal ml-1">
                            ({c.filtroFavorito.unidades})
                          </span>
                        </button>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      {c.ultimaCompraFecha ? (
                        <div>
                          <span className="block text-slate-700">
                            {new Date(c.ultimaCompraFecha).toLocaleDateString('es-AR')}
                          </span>
                          <span className="text-[11px] text-slate-600">
                            hace {c.diasDesdeUltimaCompra}d
                            {c.frecuenciaPromedioDias !== null
                              ? ` • c/${c.frecuenciaPromedioDias}d`
                              : ''}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-600 italic">Nunca</span>
                      )}
                    </td>
                    <td className="p-3 text-right font-mono whitespace-nowrap">
                      {c.deudaActual > 0.01 ? (
                        <span className="font-bold text-red-700 block">
                          -{formatearMonedaAR(c.deudaActual)}
                        </span>
                      ) : c.saldoAFavor > 0.01 ? (
                        <span className="font-bold text-emerald-700 block">
                          +{formatearMonedaAR(c.saldoAFavor)}
                        </span>
                      ) : (
                        <span className="text-slate-700 font-semibold block">Al día</span>
                      )}
                      <span className="text-[11px] text-slate-600 block whitespace-nowrap">
                        {etiquetaCategoriaVelocidad(c.categoriaVelocidadPago)}
                      </span>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onFiltrarCliente(c.cliente.id)}
                          className="px-2.5 py-1.5 min-h-[36px] rounded bg-blue-50 hover:bg-blue-900 text-blue-900 hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                          title="Filtrar todo el panel por este cliente"
                        >
                          Analizar
                        </button>
                        <Link
                          href={`/admin/clientes/${c.cliente.id}`}
                          className="px-2.5 py-1.5 min-h-[36px] rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold inline-flex items-center"
                        >
                          Ficha →
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
