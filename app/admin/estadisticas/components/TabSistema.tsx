'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { ResultadoEstadisticas } from '@/lib/estadisticas';
import {
  GraficoBarrasHorizontales,
  TarjetaKPI,
  formatearMonedaAR,
  formatearNumeroAR,
} from './GraficosSVG';

interface TabSistemaProps {
  resultado: ResultadoEstadisticas;
  onConsultarFiltro: (codigo: string) => void;
}

export default function TabSistema({ resultado, onConsultarFiltro }: TabSistemaProps) {
  const [listaDetalle, setListaDetalle] = useState<'sin_imagen' | 'sin_precio' | 'huerfanos' | null>(
    null
  );

  const { saludSistema } = resultado;
  const { catalogo, parqueVehicular, listasPrecios, integridad } = saludSistema;

  const pctImagen = catalogo.total > 0 ? Math.round((catalogo.conImagen / catalogo.total) * 100) : 0;
  const pctPrecio = catalogo.total > 0 ? Math.round((catalogo.conPrecio / catalogo.total) * 100) : 0;
  const pctVehiculos =
    catalogo.total > 0 ? Math.round((catalogo.conVehiculos / catalogo.total) * 100) : 0;

  const barrasMarcas = parqueVehicular.topMarcasCatalogo.map((m) => ({
    id: m.marca,
    label: m.marca,
    sublabel: `${m.filtrosUnicos} ${m.filtrosUnicos === 1 ? 'filtro distinto' : 'filtros distintos'}`,
    valor: m.aplicaciones,
    valorTexto: `${formatearNumeroAR(m.aplicaciones)} apps`,
    colorClass: 'bg-blue-900',
  }));

  const barrasFiltrosVeh = parqueVehicular.topFiltrosMasVehiculos.map((f) => ({
    id: f.codigo_fhl,
    label: f.codigo_fhl,
    sublabel: `${f.marcas} ${f.marcas === 1 ? 'marca' : 'marcas'}`,
    valor: f.aplicaciones,
    valorTexto: `${formatearNumeroAR(f.aplicaciones)} ${f.aplicaciones === 1 ? 'vehículo' : 'vehículos'}`,
    colorClass: 'bg-indigo-700',
  }));

  const codigosModalListado =
    listaDetalle === 'sin_imagen'
      ? catalogo.codigosSinImagen
      : listaDetalle === 'sin_precio'
      ? catalogo.codigosSinPrecio
      : listaDetalle === 'huerfanos'
      ? catalogo.codigosHuerfanos
      : [];

  return (
    <div className="space-y-6">
      {/* Salud del Catálogo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <TarjetaKPI
          titulo="Filtros en Catálogo (Tabla A)"
          valor={String(catalogo.total)}
          subtitulo={`${catalogo.activosWeb} visibles web • ${catalogo.ocultosWeb} ocultos • ${catalogo.enPapelera} papelera`}
          acento="blue"
        />
        <TarjetaKPI
          titulo="Cobertura de Fotos"
          valor={`${pctImagen}%`}
          subtitulo={`${catalogo.conImagen} con imagen • ${catalogo.sinImagen} sin foto`}
          acento={catalogo.sinImagen > 0 ? 'amber' : 'emerald'}
          ariaExpanded={listaDetalle === 'sin_imagen'}
          onClick={() =>
            setListaDetalle(listaDetalle === 'sin_imagen' ? null : 'sin_imagen')
          }
        />
        <TarjetaKPI
          titulo="Cobertura de Precios Base"
          valor={`${pctPrecio}%`}
          subtitulo={`${catalogo.conPrecio} con precio • ${catalogo.sinPrecio} sin precio`}
          acento={catalogo.sinPrecio > 0 ? 'amber' : 'emerald'}
          ariaExpanded={listaDetalle === 'sin_precio'}
          onClick={() =>
            setListaDetalle(listaDetalle === 'sin_precio' ? null : 'sin_precio')
          }
        />
        <TarjetaKPI
          titulo="Cobertura Vehicular (Tabla B)"
          valor={`${pctVehiculos}%`}
          subtitulo={`${parqueVehicular.totalAplicaciones} apps en ${parqueVehicular.marcasUnicas} marcas • ${catalogo.huerfanosSinVehiculos} sin autos`}
          acento={catalogo.huerfanosSinVehiculos > 0 ? 'amber' : 'emerald'}
          ariaExpanded={listaDetalle === 'huerfanos'}
          onClick={() =>
            setListaDetalle(listaDetalle === 'huerfanos' ? null : 'huerfanos')
          }
        />
      </div>

      {/* Desplegable de códigos con faltantes del catálogo */}
      {listaDetalle && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider">
              {listaDetalle === 'sin_imagen'
                ? `Filtros sin imagen (${codigosModalListado.length})`
                : listaDetalle === 'sin_precio'
                ? `Filtros sin precio base (${codigosModalListado.length})`
                : `Filtros sin vehículos asociados en Tabla B (${codigosModalListado.length})`}
            </h3>
            <button
              type="button"
              onClick={() => setListaDetalle(null)}
              className="text-xs font-bold text-amber-900 hover:underline cursor-pointer px-2.5 py-1.5 min-h-[36px]"
            >
              Cerrar
            </button>
          </div>
          {codigosModalListado.length === 0 ? (
            <p className="text-xs text-emerald-800 font-semibold">
              Cobertura al 100%, no hay códigos faltantes en esta categoría.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {codigosModalListado.map((cod) => (
                <button
                  key={cod}
                  type="button"
                  onClick={() => onConsultarFiltro(cod)}
                  className="px-3 py-1.5 min-h-[34px] bg-white border border-amber-300 rounded font-mono text-xs font-bold text-slate-800 hover:text-blue-900 hover:border-blue-400 cursor-pointer"
                >
                  {cod}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Listas de Precios */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Rendimiento y Cobertura de Listas de Precios ({listasPrecios.length})
            </h2>
            <p className="text-xs text-slate-600">
              Tarifas personalizadas por cliente registradas en el sistema:{' '}
              <strong className="text-slate-800">{saludSistema.totalPreciosPersonalizadosCliente}</strong>
            </p>
          </div>
          <Link
            href="/admin/listas-precios"
            className="text-xs font-bold text-blue-900 hover:underline inline-flex items-center min-h-[36px] px-2"
          >
            Administrar listas →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
              <tr>
                <th scope="col" className="p-3">Lista</th>
                <th scope="col" className="p-3">Tipo</th>
                <th scope="col" className="p-3 text-right">Ítems Cargados</th>
                <th scope="col" className="p-3 text-right">Cobertura Catálogo</th>
                <th scope="col" className="p-3 text-right">Precio Prom.</th>
                <th scope="col" className="p-3 text-center">Clientes Asignados</th>
                <th scope="col" className="p-3 text-center">Pedidos Período</th>
                <th scope="col" className="p-3 text-right">Facturación Período</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listasPrecios.map((lp) => (
                <tr key={lp.id} className="hover:bg-slate-50">
                  <td className="p-3 font-bold text-slate-900">
                    {lp.nombre}
                    {lp.esPredeterminada && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 text-[11px] font-black uppercase">
                        Predet.
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-slate-700 uppercase text-[11px] font-bold">
                    {lp.tipoAjuste}
                    {lp.tipoAjuste === 'porcentaje' ? ` (${lp.porcentaje}%)` : ''}
                  </td>
                  <td className="p-3 text-right font-mono font-bold text-slate-800">
                    {lp.itemsCargados}
                  </td>
                  <td className="p-3 text-right font-mono text-slate-600">
                    {lp.coberturaCatalogoPct}%
                  </td>
                  <td className="p-3 text-right font-mono text-slate-700">
                    {lp.precioPromedio > 0 ? formatearMonedaAR(lp.precioPromedio) : '—'}
                  </td>
                  <td className="p-3 text-center font-mono font-bold text-slate-800">
                    {lp.clientesAsignados}
                  </td>
                  <td className="p-3 text-center font-mono text-slate-700">
                    {lp.pedidosPeriodo}
                  </td>
                  <td className="p-3 text-right font-mono font-black text-blue-900">
                    {formatearMonedaAR(lp.facturacionPeriodo)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Parque Vehicular */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Top 15 Marcas con Más Aplicaciones (Tabla B)
            </h2>
            <p className="text-xs text-slate-600">
              Total de {formatearNumeroAR(parqueVehicular.totalAplicaciones)} aplicaciones registradas
            </p>
          </div>
          <GraficoBarrasHorizontales items={barrasMarcas} />
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div>
            <h2 className="text-sm font-black text-slate-900">
              Filtros Más Versátiles (Mayor Parque Compatible)
            </h2>
            <p className="text-xs text-slate-600">
              Hacé clic en un filtro para consultar sus ventas reales
            </p>
          </div>
          <GraficoBarrasHorizontales
            items={barrasFiltrosVeh}
            onSelect={(cod) => onConsultarFiltro(cod)}
          />
        </div>
      </div>

      {/* Auditoría de Integridad de Datos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Ítems Vendidos Fuera de Catálogo ({integridad.codigosFueraDeCatalogo.length})
            </h2>
            <p className="text-[11px] text-slate-600">
              Códigos cargados manualmente en pedidos que no figuran en Tabla A
            </p>
          </div>
          {integridad.codigosFueraDeCatalogo.length === 0 ? (
            <p className="p-6 text-center text-xs text-emerald-700 font-semibold">
              Todos los ítems vendidos existen en el catálogo principal.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px] sticky top-0">
                  <tr>
                    <th scope="col" className="p-2.5">Código / Descripción</th>
                    <th scope="col" className="p-2.5 text-center">Pedidos</th>
                    <th scope="col" className="p-2.5 text-right">Unidades</th>
                    <th scope="col" className="p-2.5 text-right">Facturación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {integridad.codigosFueraDeCatalogo.map((c) => (
                    <tr key={c.codigo_fhl} className="hover:bg-slate-50">
                      <td className="p-2.5">
                        <button
                          type="button"
                          onClick={() => onConsultarFiltro(c.codigo_fhl)}
                          className="font-mono font-bold text-blue-900 hover:underline cursor-pointer text-left min-h-[34px] inline-flex items-center"
                        >
                          {c.codigo_fhl}
                        </button>
                      </td>
                      <td className="p-2.5 text-center font-mono">{c.pedidosCount}</td>
                      <td className="p-2.5 text-right font-mono font-bold">
                        {formatearNumeroAR(c.unidades)}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold">
                        {formatearMonedaAR(c.facturacion)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div>
            <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Completitud de Fichas de Clientes
            </h2>
            <p className="text-[11px] text-slate-600">
              Datos faltantes útiles para facturación, tarifas y logística
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span>Clientes sin Lista de Precios asignada</span>
                <span className="font-mono">{integridad.clientesSinListaPrecio.length}</span>
              </div>
              {integridad.clientesSinListaPrecio.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {integridad.clientesSinListaPrecio.slice(0, 12).map((c) => (
                    <Link
                      key={c.id}
                      href={`/admin/clientes/${c.id}`}
                      className="px-2.5 py-1.5 min-h-[34px] rounded bg-white border border-slate-200 text-[11px] font-semibold text-blue-900 hover:underline inline-flex items-center"
                    >
                      {c.nombre}
                    </Link>
                  ))}
                  {integridad.clientesSinListaPrecio.length > 12 && (
                    <span className="text-[11px] font-semibold text-slate-600 px-1">
                      +{integridad.clientesSinListaPrecio.length - 12} más
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span>Clientes sin CUIT</span>
                <span className="font-mono">{integridad.clientesSinCuit.length}</span>
              </div>
              {integridad.clientesSinCuit.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {integridad.clientesSinCuit.slice(0, 8).map((c) => (
                    <Link
                      key={c.id}
                      href={`/admin/clientes/${c.id}`}
                      className="px-2.5 py-1.5 min-h-[34px] rounded bg-white border border-slate-200 text-[11px] font-semibold text-blue-900 hover:underline inline-flex items-center"
                    >
                      {c.nombre}
                    </Link>
                  ))}
                  {integridad.clientesSinCuit.length > 8 && (
                    <span className="text-[11px] font-semibold text-slate-600 px-1">
                      +{integridad.clientesSinCuit.length - 8} más
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span>Clientes sin Dirección</span>
                <span className="font-mono">{integridad.clientesSinDireccion.length}</span>
              </div>
              {integridad.clientesSinDireccion.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {integridad.clientesSinDireccion.slice(0, 8).map((c) => (
                    <Link
                      key={c.id}
                      href={`/admin/clientes/${c.id}`}
                      className="px-2.5 py-1.5 min-h-[34px] rounded bg-white border border-slate-200 text-[11px] font-semibold text-blue-900 hover:underline inline-flex items-center"
                    >
                      {c.nombre}
                    </Link>
                  ))}
                  {integridad.clientesSinDireccion.length > 8 && (
                    <span className="text-[11px] font-semibold text-slate-600 px-1">
                      +{integridad.clientesSinDireccion.length - 8} más
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
