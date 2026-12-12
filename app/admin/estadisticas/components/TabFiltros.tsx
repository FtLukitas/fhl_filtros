'use client';

import { useMemo, useState } from 'react';
import { compararCodigoFiltro } from '@/lib/codigos';
import type { ClaseABC, ResultadoEstadisticas } from '@/lib/estadisticas';
import {
  GraficoBarrasHorizontales,
  GraficoDona,
  formatearMonedaAR,
  formatearNumeroAR,
  limpiarTextoAplicacion,
} from './GraficosSVG';

interface TabFiltrosProps {
  resultado: ResultadoEstadisticas;
  onConsultarFiltro: (codigo: string) => void;
}

type PresetRankingFiltro =
  | 'mas_vendidos_uds'
  | 'mayor_facturacion'
  | 'mas_frecuentes'
  | 'menos_vendidos'
  | 'sin_ventas'
  | 'codigo';

export default function TabFiltros({ resultado, onConsultarFiltro }: TabFiltrosProps) {
  const [preset, setPreset] = useState<PresetRankingFiltro>('mas_vendidos_uds');
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<'todos' | 'fhl' | 'manuales'>('todos');
  const [filtroABC, setFiltroABC] = useState<'todas' | ClaseABC>('todas');
  const [metricaGrafico, setMetricaGrafico] = useState<'unidades' | 'facturacion'>('unidades');

  const filtrosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    let base = resultado.rankingsFiltros.filter((f) => {
      if (filtroTipo === 'fhl' && !f.esFHL) return false;
      if (filtroTipo === 'manuales' && f.esFHL) return false;
      if (filtroABC !== 'todas' && f.claseABC !== filtroABC) return false;
      if (q) {
        const matchCod = f.codigo_fhl.toLowerCase().includes(q);
        const matchDesc = (f.descripcion || '').toLowerCase().includes(q);
        const matchEq = (f.equivalencias || '').toLowerCase().includes(q);
        if (!matchCod && !matchDesc && !matchEq) return false;
      }
      return true;
    });

    if (preset === 'sin_ventas') {
      base = base.filter((f) => f.unidadesVendidas === 0);
    } else if (preset === 'menos_vendidos') {
      base = base.filter((f) => f.unidadesVendidas > 0);
    }

    return [...base].sort((a, b) => {
      switch (preset) {
        case 'mayor_facturacion':
          return b.facturacionTotal - a.facturacionTotal || b.unidadesVendidas - a.unidadesVendidas;
        case 'mas_frecuentes':
          return b.pedidosCount - a.pedidosCount || b.clientesUnicosCount - a.clientesUnicosCount;
        case 'menos_vendidos':
          return a.unidadesVendidas - b.unidadesVendidas || a.facturacionTotal - b.facturacionTotal;
        case 'sin_ventas':
        case 'codigo':
          return compararCodigoFiltro(a.codigo_fhl, b.codigo_fhl);
        case 'mas_vendidos_uds':
        default:
          return b.unidadesVendidas - a.unidadesVendidas || b.facturacionTotal - a.facturacionTotal;
      }
    });
  }, [resultado.rankingsFiltros, busqueda, filtroTipo, filtroABC, preset]);

  const top15Grafico = useMemo(() => {
    const vendidos = resultado.rankingsFiltros.filter((f) => f.unidadesVendidas > 0);
    const ordenados = [...vendidos].sort((a, b) =>
      metricaGrafico === 'unidades'
        ? b.unidadesVendidas - a.unidadesVendidas
        : b.facturacionTotal - a.facturacionTotal
    );
    return ordenados.slice(0, 15).map((f) => {
      const descLimpia = limpiarTextoAplicacion(f.descripcion, true);
      return {
        id: f.codigo_fhl,
        label: f.codigo_fhl,
        sublabel:
          descLimpia ||
          `${f.clientesUnicosCount} ${f.clientesUnicosCount === 1 ? 'cliente' : 'clientes'}`,
        badge: f.claseABC !== 'SIN_VENTAS' ? `Clase ${f.claseABC}` : undefined,
        valor: metricaGrafico === 'unidades' ? f.unidadesVendidas : f.facturacionTotal,
        valorTexto:
          metricaGrafico === 'unidades'
            ? `${formatearNumeroAR(f.unidadesVendidas)} uds`
            : formatearMonedaAR(f.facturacionTotal),
        porcentaje: f.participacionFacturacionPct,
        colorClass: metricaGrafico === 'unidades' ? 'bg-blue-900' : 'bg-emerald-700',
      };
    });
  }, [resultado.rankingsFiltros, metricaGrafico]);

  const segmentosABC = useMemo(() => {
    const grupos: Record<ClaseABC, { count: number; fact: number }> = {
      A: { count: 0, fact: 0 },
      B: { count: 0, fact: 0 },
      C: { count: 0, fact: 0 },
      SIN_VENTAS: { count: 0, fact: 0 },
    };
    for (const f of resultado.rankingsFiltros) {
      grupos[f.claseABC].count += 1;
      grupos[f.claseABC].fact += f.facturacionTotal;
    }
    const totalItems = Math.max(1, resultado.rankingsFiltros.length);
    return [
      {
        clave: 'A',
        etiqueta: `Clase A (80% fact.) • ${grupos.A.count} ${grupos.A.count === 1 ? 'ítem' : 'ítems'}`,
        valor: grupos.A.count,
        valorTexto: formatearMonedaAR(grupos.A.fact),
        porcentaje: (grupos.A.count / totalItems) * 100,
        color: '#1e3a8a',
      },
      {
        clave: 'B',
        etiqueta: `Clase B (15% fact.) • ${grupos.B.count} ${grupos.B.count === 1 ? 'ítem' : 'ítems'}`,
        valor: grupos.B.count,
        valorTexto: formatearMonedaAR(grupos.B.fact),
        porcentaje: (grupos.B.count / totalItems) * 100,
        color: '#0284c7',
      },
      {
        clave: 'C',
        etiqueta: `Clase C (5% fact.) • ${grupos.C.count} ${grupos.C.count === 1 ? 'ítem' : 'ítems'}`,
        valor: grupos.C.count,
        valorTexto: formatearMonedaAR(grupos.C.fact),
        porcentaje: (grupos.C.count / totalItems) * 100,
        color: '#475569',
      },
      {
        clave: 'SIN_VENTAS',
        etiqueta: `Sin ventas • ${grupos.SIN_VENTAS.count} ${grupos.SIN_VENTAS.count === 1 ? 'ítem' : 'ítems'}`,
        valor: grupos.SIN_VENTAS.count,
        valorTexto: '$0',
        porcentaje: (grupos.SIN_VENTAS.count / totalItems) * 100,
        color: '#cbd5e1',
      },
    ];
  }, [resultado.rankingsFiltros]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Top 15 Productos Más Vendidos
              </h2>
              <p className="text-xs text-slate-600">
                Hacé clic en cualquier código para abrir su consulta individual
              </p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-bold self-start" role="group" aria-label="Métrica del Top 15">
              <button
                type="button"
                aria-pressed={metricaGrafico === 'unidades'}
                onClick={() => setMetricaGrafico('unidades')}
                className={`min-h-[34px] px-2.5 py-1 rounded-md cursor-pointer ${
                  metricaGrafico === 'unidades' ? 'bg-blue-900 text-white' : 'text-slate-700'
                }`}
              >
                Por Unidades
              </button>
              <button
                type="button"
                aria-pressed={metricaGrafico === 'facturacion'}
                onClick={() => setMetricaGrafico('facturacion')}
                className={`min-h-[34px] px-2.5 py-1 rounded-md cursor-pointer ${
                  metricaGrafico === 'facturacion' ? 'bg-emerald-700 text-white' : 'text-slate-700'
                }`}
              >
                Por Facturación ($)
              </button>
            </div>
          </div>

          <GraficoBarrasHorizontales
            items={top15Grafico}
            onSelect={(codigo) => onConsultarFiltro(codigo)}
          />
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4 overflow-hidden">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Clasificación Pareto ABC del Catálogo
            </h2>
            <p className="text-xs text-slate-600">
              Concentración de facturación sobre el total de códigos activos y vendidos
            </p>
          </div>

          <GraficoDona
            layout="vertical"
            segmentos={segmentosABC}
            centroTitulo="Ítems"
            centroValor={String(resultado.rankingsFiltros.length)}
          />

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 space-y-1">
            <p>
              <strong className="text-slate-900">Clase A:</strong> Filtros estrella que concentran el 80% de la facturación.
            </p>
            <p>
              <strong className="text-slate-900">Clase B / C:</strong> Rotación media y baja.
            </p>
            <p>
              <strong className="text-slate-900">Sin ventas:</strong> Stock de catálogo sin salidas en el período elegido.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Ranking Completo de Filtros &amp; Productos ({filtrosFiltrados.length})
              </h2>
              <p className="text-xs text-slate-600">
                Cambiá de vista para ver los más vendidos, menos vendidos, sin rotación o por número FHL
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Orden del ranking de filtros">
              {(
                [
                  { id: 'mas_vendidos_uds', label: 'Más vendidos (Uds)' },
                  { id: 'mayor_facturacion', label: 'Mayor facturación ($)' },
                  { id: 'mas_frecuentes', label: 'Más frecuentes' },
                  { id: 'menos_vendidos', label: 'Menos vendidos' },
                  { id: 'sin_ventas', label: 'Sin ventas (0)' },
                  { id: 'codigo', label: 'Orden N° FHL' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={preset === p.id}
                  onClick={() => setPreset(p.id)}
                  className={`min-h-[34px] px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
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

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label htmlFor="filtros-buscar-texto" className="sr-only">
                Filtrar por código FHL, equivalencia o aplicación
              </label>
              <input
                id="filtros-buscar-texto"
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Filtrar por código FHL, equivalencia o aplicación..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <select
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value as typeof filtroTipo)}
              aria-label="Filtrar por tipo de producto"
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
            >
              <option value="todos">Todos los ítems</option>
              <option value="fhl">Solo filtros FHL</option>
              <option value="manuales">Solo accesorios / manuales</option>
            </select>
            <select
              value={filtroABC}
              onChange={(e) => setFiltroABC(e.target.value as typeof filtroABC)}
              aria-label="Filtrar por clase ABC"
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
            >
              <option value="todas">Todas las clases ABC</option>
              <option value="A">Solo Clase A</option>
              <option value="B">Solo Clase B</option>
              <option value="C">Solo Clase C</option>
              <option value="SIN_VENTAS">Solo Sin Ventas</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px] sticky top-0 z-10">
              <tr>
                <th scope="col" className="p-3">#</th>
                <th scope="col" className="p-3">Código</th>
                <th scope="col" className="p-3 text-center">ABC</th>
                <th scope="col" className="p-3 text-right">Unidades</th>
                <th scope="col" className="p-3 text-right">Facturación</th>
                <th scope="col" className="p-3 text-right">% Part.</th>
                <th scope="col" className="p-3 text-center">Pedidos</th>
                <th scope="col" className="p-3 text-center">Clientes</th>
                <th scope="col" className="p-3 text-right">Prom. Precio</th>
                <th scope="col" className="p-3">Última Venta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtrosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-600 italic">
                    No se encontraron filtros con los criterios seleccionados.
                  </td>
                </tr>
              ) : (
                filtrosFiltrados.map((f, idx) => (
                  <tr key={f.codigo_fhl} className="hover:bg-blue-50/40 transition-colors">
                    <td className="p-3 font-mono text-slate-600 font-bold">{idx + 1}</td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => onConsultarFiltro(f.codigo_fhl)}
                        className="font-mono font-bold text-blue-900 hover:underline text-left cursor-pointer block py-0.5"
                        title="Ver quién pidió este filtro"
                      >
                        {f.codigo_fhl}
                      </button>
                      <span className="text-[11px] text-slate-600 block max-w-[240px] truncate">
                        {limpiarTextoAplicacion(f.descripcion, true) || (f.enCatalogo ? 'Sin descripción' : 'Ítem manual')}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          f.claseABC === 'A'
                            ? 'bg-blue-100 text-blue-900'
                            : f.claseABC === 'B'
                            ? 'bg-sky-100 text-sky-900'
                            : f.claseABC === 'C'
                            ? 'bg-slate-200 text-slate-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {f.claseABC === 'SIN_VENTAS' ? '0' : f.claseABC}
                      </span>
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-900">
                      {formatearNumeroAR(f.unidadesVendidas)}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-900">
                      {formatearMonedaAR(f.facturacionTotal)}
                    </td>
                    <td className="p-3 text-right font-mono text-slate-700">
                      {f.participacionFacturacionPct}%
                    </td>
                    <td className="p-3 text-center font-mono text-slate-800">{f.pedidosCount}</td>
                    <td className="p-3 text-center font-mono text-slate-800">
                      {f.clientesUnicosCount}
                    </td>
                    <td className="p-3 text-right font-mono text-slate-700">
                      {f.precioPromedioVendido > 0 ? formatearMonedaAR(f.precioPromedioVendido) : '—'}
                    </td>
                    <td className="p-3 text-slate-700">
                      {f.ultimaVentaFecha ? (
                        <div>
                          <span className="block">
                            {new Date(f.ultimaVentaFecha).toLocaleDateString('es-AR')}
                          </span>
                          <span className="text-[11px] text-slate-600">
                            hace {f.diasDesdeUltimaVenta}d
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Filtros que se Piden Juntos (Afinidad / Cross-Selling)
            </h2>
            <p className="text-xs text-slate-600">
              Combinaciones más frecuentes dentro de un mismo pedido
            </p>
          </div>
          {resultado.afinidadFiltros.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-600 italic">
              Sin pedidos multi-ítem en el período.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {resultado.afinidadFiltros.map((par) => (
                <div
                  key={`${par.codigoA}-${par.codigoB}`}
                  className="px-4 py-2 flex items-center justify-between text-xs hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2 font-mono font-bold">
                    <button
                      type="button"
                      onClick={() => onConsultarFiltro(par.codigoA)}
                      className="min-h-[32px] px-2 py-1 rounded bg-blue-50 text-blue-900 hover:bg-blue-100 hover:underline cursor-pointer"
                    >
                      {par.codigoA}
                    </button>
                    <span className="text-slate-600">+</span>
                    <button
                      type="button"
                      onClick={() => onConsultarFiltro(par.codigoB)}
                      className="min-h-[32px] px-2 py-1 rounded bg-blue-50 text-blue-900 hover:bg-blue-100 hover:underline cursor-pointer"
                    >
                      {par.codigoB}
                    </button>
                  </div>
                  <div className="font-mono text-right">
                    <span className="font-bold text-slate-900">{par.pedidosJuntos} ped.</span>
                    <span className="text-[11px] text-slate-600 ml-2">
                      ({par.porcentajePedidos}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Demanda Asociada por Marca de Vehículo (Tabla B)
            </h2>
            <p className="text-xs text-slate-600">
              Unidades vendidas de filtros compatibles con cada automotriz (un filtro multi-marca suma a cada marca compatible)
            </p>
          </div>
          {resultado.demandaPorMarcaVehiculo.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-600 italic">
              Sin coincidencias entre ventas y Tabla B en el período.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px] sticky top-0">
                  <tr>
                    <th scope="col" className="p-3">Marca</th>
                    <th scope="col" className="p-3 text-right">Unidades Asoc.</th>
                    <th scope="col" className="p-3 text-center">Filtros Vend.</th>
                    <th scope="col" className="p-3 text-center">Apps Catálogo</th>
                    <th scope="col" className="p-3 text-right">Facturación Asoc.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {resultado.demandaPorMarcaVehiculo.slice(0, 20).map((m) => (
                    <tr key={m.marca} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-900">{m.marca}</td>
                      <td className="p-3 text-right font-mono font-bold text-blue-900">
                        {formatearNumeroAR(m.unidadesAsociadas)}
                      </td>
                      <td className="p-3 text-center font-mono text-slate-800">
                        {m.filtrosDistintosVendidos}
                      </td>
                      <td className="p-3 text-center font-mono text-slate-600">
                        {m.aplicacionesEnCatalogo}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-slate-900">
                        {formatearMonedaAR(m.facturacionAsociada)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
