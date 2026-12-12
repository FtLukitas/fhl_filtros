'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import type { PuntoTemporal } from '@/lib/estadisticas';

export function formatearMonedaAR(valor: number, decimales: number = 0): string {
  const safe = Number.isFinite(valor) ? valor : 0;
  return `$${safe.toLocaleString('es-AR', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })}`;
}

export function formatearNumeroAR(valor: number, decimales: number = 0): string {
  const safe = Number.isFinite(valor) ? valor : 0;
  return safe.toLocaleString('es-AR', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });
}

/**
 * Limpia saltos de línea y artefactos importados (ej. "Equivalencias Dimensiones"
 * al final de la descripción de aplicación) para evitar cortes o ruido visual.
 */
export function limpiarTextoAplicacion(
  texto?: string | null,
  unaLinea: boolean = false
): string {
  if (!texto) return '';
  let limpio = texto
    .replace(/\s*\bEquivalencias\s+Dimensiones\b\s*$/i, '')
    .trim();
  if (unaLinea) {
    limpio = limpio
      .replace(/\r?\n+/g, ' • ')
      .replace(/\s{2,}/g, ' ')
      .replace(/(?:\s*•\s*){2,}/g, ' • ')
      .replace(/^\s*•\s*|\s*•\s*$/g, '')
      .trim();
  } else {
    limpio = limpio.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  return limpio;
}

function formatearCompacto(valor: number, esMoneda: boolean): string {
  const abs = Math.abs(valor);
  const pref = esMoneda ? '$' : '';
  if (abs >= 1_000_000) {
    return `${pref}${(valor / 1_000_000).toFixed(1).replace('.0', '')}M`;
  }
  if (abs >= 1_000) {
    return `${pref}${(valor / 1_000).toFixed(1).replace('.0', '')}k`;
  }
  return `${pref}${Math.round(valor)}`;
}

// ---------------------------------------------------------------------------
// Tarjeta KPI
// ---------------------------------------------------------------------------
export type AcentoKPI = 'slate' | 'blue' | 'emerald' | 'amber' | 'red' | 'indigo';

const ESTILOS_ACENTO: Record<AcentoKPI, { iconoBg: string; valor: string }> = {
  slate: { iconoBg: 'bg-slate-100 text-slate-700', valor: 'text-slate-900' },
  blue: { iconoBg: 'bg-blue-50 text-blue-900', valor: 'text-blue-950' },
  emerald: { iconoBg: 'bg-emerald-50 text-emerald-700', valor: 'text-emerald-800' },
  amber: { iconoBg: 'bg-amber-50 text-amber-800', valor: 'text-amber-800' },
  red: { iconoBg: 'bg-red-50 text-red-700', valor: 'text-red-700' },
  indigo: { iconoBg: 'bg-indigo-50 text-indigo-800', valor: 'text-indigo-900' },
};

export interface TarjetaKPIProps {
  titulo: string;
  valor: string;
  subtitulo?: string;
  icono?: ReactNode;
  acento?: AcentoKPI;
  variacionPct?: number | null;
  variacionEtiqueta?: string;
  compacto?: boolean;
  onClick?: () => void;
  ariaExpanded?: boolean;
}

export function TarjetaKPI({
  titulo,
  valor,
  subtitulo,
  icono,
  acento = 'slate',
  variacionPct,
  variacionEtiqueta = 'vs período anterior',
  compacto = false,
  onClick,
  ariaExpanded,
}: TarjetaKPIProps) {
  const estilo = ESTILOS_ACENTO[acento];
  const baseClass =
    'min-w-0 bg-white rounded-xl p-4 sm:p-5 border border-slate-200 shadow-xs flex flex-col justify-between text-left transition-all';
  const interactivoClass = onClick
    ? 'hover:border-blue-400 hover:shadow-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600'
    : '';

  const contenido = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider leading-tight">
          {titulo}
        </span>
        {icono && (
          <div className={`p-2 rounded-lg shrink-0 ${estilo.iconoBg}`}>{icono}</div>
        )}
      </div>

      <div className="mt-3 min-w-0">
        <span
          title={valor}
          className={`${
            compacto ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
          } font-bold font-mono tabular-nums block tracking-tight whitespace-nowrap truncate ${estilo.valor}`}
        >
          {valor}
        </span>
        <div className="mt-1.5 flex items-center justify-between gap-2 flex-wrap">
          {subtitulo && (
            <span className="text-xs text-slate-600 font-medium">{subtitulo}</span>
          )}
          {variacionPct !== undefined && variacionPct !== null && (
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold font-mono ${
                variacionPct > 0
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : variacionPct < 0
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'bg-slate-100 text-slate-700 border border-slate-200'
              }`}
              title={variacionEtiqueta}
            >
              {variacionPct > 0 ? '+' : ''}
              {variacionPct.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%
            </span>
          )}
        </div>
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-expanded={ariaExpanded}
        className={`${baseClass} ${interactivoClass}`}
      >
        {contenido}
      </button>
    );
  }

  return <div className={baseClass}>{contenido}</div>;
}

// ---------------------------------------------------------------------------
// Gráfico Serie Temporal (SVG interactivo accesible)
// ---------------------------------------------------------------------------
export interface GraficoSerieTemporalProps {
  puntos: PuntoTemporal[];
  modo: 'facturacion_cobranzas' | 'facturacion' | 'pedidos' | 'unidades';
  altura?: number;
  vacioTexto?: string;
}

export function GraficoSerieTemporal({
  puntos,
  modo,
  altura = 250,
  vacioTexto = 'Sin datos para graficar en el período seleccionado.',
}: GraficoSerieTemporalProps) {
  const [activoIdx, setActivoIdx] = useState<number | null>(null);

  if (!puntos || puntos.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-slate-600 italic border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
        {vacioTexto}
      </div>
    );
  }

  const esMoneda = modo === 'facturacion_cobranzas' || modo === 'facturacion';
  const dobleBarra = modo === 'facturacion_cobranzas';

  const valores = puntos.flatMap((p) => {
    if (modo === 'facturacion_cobranzas') return [p.facturacion, p.cobranzas];
    if (modo === 'facturacion') return [p.facturacion];
    if (modo === 'pedidos') return [p.pedidos];
    return [p.unidades];
  });

  const maxBruto = Math.max(1, ...valores);
  const maxY = maxBruto * 1.12;

  const viewW = 1040;
  const viewH = altura;
  const padL = 70;
  const padR = 28;
  const padT = 24;
  const padB = 34;
  const chartW = viewW - padL - padR;
  const chartH = viewH - padT - padB;

  const n = puntos.length;
  const slotW = chartW / n;
  const barGroupW = Math.min(48, Math.max(8, slotW * 0.68));
  const singleBarW = dobleBarra ? Math.max(4, (barGroupW - 3) / 2) : barGroupW;
  const minLabelPx = 74;
  const stepLabel = Math.max(1, Math.ceil(minLabelPx / Math.max(1, slotW)));

  const ticksRaw = [0, 0.25, 0.5, 0.75, 1];
  const etiquetasVistas = new Set<string>();
  const ticks = ticksRaw.map((t) => {
    const label = formatearCompacto(maxY * t, esMoneda);
    const mostrarTexto = !etiquetasVistas.has(label);
    etiquetasVistas.add(label);
    return { t, label, mostrarTexto };
  });

  const puntoActivo = activoIdx !== null ? puntos[activoIdx] : null;

  return (
    <div
      className="relative select-none"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setActivoIdx(null);
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 min-h-[30px]">
        <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-slate-700">
          {esMoneda && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-900 inline-block" aria-hidden="true" />
              Facturación
            </span>
          )}
          {dobleBarra && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" aria-hidden="true" />
              Cobranzas
            </span>
          )}
          {modo === 'pedidos' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-900 inline-block" aria-hidden="true" />
              Cantidad de Pedidos
            </span>
          )}
          {modo === 'unidades' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-indigo-700 inline-block" aria-hidden="true" />
              Unidades Vendidas
            </span>
          )}
        </div>

        {puntoActivo ? (
          <div
            role="status"
            aria-live="polite"
            className="bg-slate-900 text-white px-3 py-1 rounded-md text-[11px] font-mono flex flex-wrap items-center gap-x-3 gap-y-1 shadow-sm"
          >
            <span className="font-sans font-bold text-blue-200">{puntoActivo.etiqueta}</span>
            {esMoneda && <span>Fact: {formatearMonedaAR(puntoActivo.facturacion, 0)}</span>}
            {dobleBarra && (
              <span className="text-emerald-300">
                Cob: {formatearMonedaAR(puntoActivo.cobranzas, 0)}
              </span>
            )}
            <span>{puntoActivo.pedidos} ped.</span>
            <span>{formatearNumeroAR(puntoActivo.unidades)} uds</span>
          </div>
        ) : (
          <span className="text-[11px] text-slate-600">
            Tocá o pasá el cursor sobre una barra para ver el detalle
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${viewW} ${viewH}`}
          className="w-full h-auto min-w-[460px]"
          role="img"
          aria-label="Gráfico de evolución temporal"
          onMouseLeave={() => setActivoIdx(null)}
        >
          {ticks.map(({ t, label, mostrarTexto }) => {
            const y = padT + chartH - t * chartH;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={viewW - padR}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={t === 0 ? undefined : '3 3'}
                  strokeWidth={1}
                />
                {mostrarTexto && (
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-slate-600 text-[11px] font-mono"
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}

          {puntos.map((pt, idx) => {
            const xCenter = padL + idx * slotW + slotW / 2;
            const isActive = activoIdx === idx;
            const val1 =
              modo === 'pedidos'
                ? pt.pedidos
                : modo === 'unidades'
                ? pt.unidades
                : pt.facturacion;
            const h1 = Math.max(val1 > 0 ? 2 : 0, (val1 / maxY) * chartH);
            const y1 = padT + chartH - h1;

            const h2 = dobleBarra
              ? Math.max(pt.cobranzas > 0 ? 2 : 0, (pt.cobranzas / maxY) * chartH)
              : 0;
            const y2 = padT + chartH - h2;

            const xStart = xCenter - barGroupW / 2;
            const mostrarEtiqueta =
              idx === 0 ||
              idx === n - 1 ||
              (idx % stepLabel === 0 &&
                idx * slotW >= minLabelPx &&
                (n - 1 - idx) * slotW >= minLabelPx);

            const resumenAria = esMoneda
              ? `${pt.etiqueta}: Facturación ${formatearMonedaAR(pt.facturacion)}${dobleBarra ? `, Cobranzas ${formatearMonedaAR(pt.cobranzas)}` : ''}, ${pt.pedidos} pedidos`
              : `${pt.etiqueta}: ${val1}`;

            return (
              <g
                key={pt.clave}
                role="button"
                tabIndex={0}
                aria-label={resumenAria}
                onMouseEnter={() => setActivoIdx(idx)}
                onFocus={() => setActivoIdx(idx)}
                onClick={() => setActivoIdx(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActivoIdx(idx);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x={padL + idx * slotW}
                  y={padT}
                  width={slotW}
                  height={chartH}
                  fill={isActive ? 'rgba(30, 58, 138, 0.08)' : 'transparent'}
                  stroke={isActive ? '#1e3a8a' : 'transparent'}
                  strokeWidth={isActive ? 1.5 : 0}
                  rx={3}
                />

                <rect
                  x={xStart}
                  y={y1}
                  width={singleBarW}
                  height={h1}
                  rx={2}
                  fill={
                    modo === 'unidades'
                      ? isActive
                        ? '#312e81'
                        : '#4338ca'
                      : isActive
                      ? '#172554'
                      : '#1e3a8a'
                  }
                />

                {dobleBarra && (
                  <rect
                    x={xStart + singleBarW + 3}
                    y={y2}
                    width={singleBarW}
                    height={h2}
                    rx={2}
                    fill={isActive ? '#047857' : '#10b981'}
                  />
                )}

                {mostrarEtiqueta && (
                  <text
                    x={xCenter}
                    y={viewH - 12}
                    textAnchor="middle"
                    className={`text-[11px] ${
                      isActive ? 'fill-slate-900 font-bold' : 'fill-slate-600'
                    }`}
                  >
                    {pt.etiqueta}
                  </text>
                )}
              </g>
            );
          })}

          {puntoActivo && activoIdx !== null && (() => {
            const xRaw = padL + activoIdx * slotW + slotW / 2;
            const valTop =
              modo === 'pedidos'
                ? puntoActivo.pedidos
                : modo === 'unidades'
                ? puntoActivo.unidades
                : dobleBarra
                ? Math.max(puntoActivo.facturacion, puntoActivo.cobranzas)
                : puntoActivo.facturacion;
            const hMax = Math.max(valTop > 0 ? 2 : 0, (valTop / maxY) * chartH);
            const yTop = Math.max(18, padT + chartH - hMax - 6);
            const textoBadge = esMoneda
              ? formatearCompacto(valTop, true)
              : modo === 'pedidos'
              ? `${puntoActivo.pedidos} ped.`
              : `${formatearNumeroAR(puntoActivo.unidades)} uds`;
            const xClamped = Math.min(viewW - padR - 40, Math.max(padL + 40, xRaw));
            return (
              <g className="pointer-events-none">
                <rect
                  x={xClamped - 38}
                  y={yTop - 15}
                  width={76}
                  height={18}
                  rx={4}
                  fill="#0f172a"
                />
                <text
                  x={xClamped}
                  y={yTop - 2.5}
                  textAnchor="middle"
                  className="fill-white text-[11px] font-mono font-bold"
                >
                  {textoBadge}
                </text>
              </g>
            );
          })()}
        </svg>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Gráfico de Barras Horizontales Interactivas
// ---------------------------------------------------------------------------
export interface ItemBarraHorizontal {
  id: string;
  label: string;
  sublabel?: string;
  valor: number;
  valorTexto: string;
  porcentaje?: number;
  colorClass?: string;
  badge?: string;
}

export interface GraficoBarrasHorizontalesProps {
  items: ItemBarraHorizontal[];
  onSelect?: (id: string) => void;
  vacioTexto?: string;
}

export function GraficoBarrasHorizontales({
  items,
  onSelect,
  vacioTexto = 'Sin datos para mostrar.',
}: GraficoBarrasHorizontalesProps) {
  if (!items || items.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-600 italic border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
        {vacioTexto}
      </div>
    );
  }

  const maxValor = Math.max(1, ...items.map((it) => it.valor));

  return (
    <div className="space-y-2.5">
      {items.map((it, idx) => {
        const anchoPct = Math.max(it.valor > 0 ? 2 : 0, Math.min(100, (it.valor / maxValor) * 100));
        const contenido = (
          <>
            <div className="flex items-center justify-between gap-2 text-xs mb-1">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="text-[11px] font-mono font-bold text-slate-600 w-6 shrink-0">
                  #{idx + 1}
                </span>
                <span
                  className={`font-bold text-slate-900 ${
                    it.sublabel
                      ? 'shrink-0 whitespace-nowrap max-w-[55%] truncate'
                      : 'min-w-0 truncate'
                  } ${onSelect ? 'group-hover:text-blue-900 group-hover:underline' : ''}`}
                >
                  {it.label}
                </span>
                {it.badge && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0">
                    {it.badge}
                  </span>
                )}
                {it.sublabel && (
                  <span className="text-[11px] text-slate-600 min-w-0 flex-1 truncate hidden sm:inline">
                    {it.sublabel}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                <span className="font-bold text-slate-900">{it.valorTexto}</span>
                {it.porcentaje !== undefined && (
                  <span className="text-[11px] text-slate-600 w-12 text-right">
                    {it.porcentaje.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>

            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${
                  it.colorClass || 'bg-blue-900'
                }`}
                style={{ width: `${anchoPct}%` }}
              />
            </div>
          </>
        );

        if (onSelect) {
          return (
            <button
              key={it.id}
              type="button"
              onClick={() => onSelect(it.id)}
              className="w-full min-h-[44px] text-left block rounded-lg p-2 transition-colors hover:bg-blue-50/70 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {contenido}
            </button>
          );
        }

        return (
          <div key={it.id} className="w-full text-left block rounded-lg p-2 hover:bg-slate-50">
            {contenido}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Gráfico de Dona SVG accesible
// ---------------------------------------------------------------------------
export interface SegmentoDona {
  clave: string;
  etiqueta: string;
  valor: number;
  valorTexto: string;
  porcentaje: number;
  color: string;
}

export interface GraficoDonaProps {
  segmentos: SegmentoDona[];
  centroTitulo?: string;
  centroValor?: string;
  vacioTexto?: string;
  layout?: 'horizontal' | 'vertical';
}

function construirArcosDona(
  segmentos: SegmentoDona[],
  total: number,
  circumference: number
): (SegmentoDona & { longitud: number; offset: number })[] {
  const arcos: (SegmentoDona & { longitud: number; offset: number })[] = [];
  let acumulado = 0;
  for (const seg of segmentos) {
    if (seg.valor <= 0) continue;
    const longitud = (seg.valor / total) * circumference;
    arcos.push({ ...seg, longitud, offset: -acumulado });
    acumulado += longitud;
  }
  return arcos;
}

export function GraficoDona({
  segmentos,
  centroTitulo,
  centroValor,
  vacioTexto = 'Sin datos disponibles.',
  layout = 'horizontal',
}: GraficoDonaProps) {
  const [hoverClave, setHoverClave] = useState<string | null>(null);
  const total = segmentos.reduce((acc, s) => acc + Math.max(0, s.valor), 0);

  if (total <= 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-600 italic border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
        {vacioTexto}
      </div>
    );
  }

  const size = layout === 'vertical' ? 156 : 164;
  const strokeWidth = 24;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const arcos = construirArcosDona(segmentos, total, circumference);
  const segActivo = hoverClave ? arcos.find((a) => a.clave === hoverClave) : null;

  return (
    <div
      className={
        layout === 'vertical'
          ? 'flex flex-col items-center gap-4 min-w-0'
          : 'flex flex-col sm:flex-row items-center gap-5 min-w-0'
      }
    >
      <div className="relative shrink-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={centroTitulo || 'Distribución'}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="transparent"
            stroke="#f1f5f9"
            strokeWidth={strokeWidth}
          />
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {arcos.map((arco) => {
              const destacado = hoverClave === arco.clave;
              return (
                <circle
                  key={arco.clave}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="transparent"
                  stroke={arco.color}
                  strokeWidth={destacado ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${arco.longitud} ${circumference}`}
                  strokeDashoffset={arco.offset}
                  onMouseEnter={() => setHoverClave(arco.clave)}
                  onMouseLeave={() => setHoverClave(null)}
                  onClick={() => setHoverClave(destacado ? null : arco.clave)}
                  className="transition-all duration-150 cursor-pointer motion-reduce:transition-none"
                />
              );
            })}
          </g>
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-5 text-center">
          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider truncate max-w-full">
            {segActivo ? segActivo.etiqueta : centroTitulo || 'Total'}
          </span>
          <span className="text-xs sm:text-sm font-bold font-mono text-slate-900 mt-0.5 truncate max-w-full">
            {segActivo ? `${segActivo.porcentaje.toFixed(1)}%` : centroValor}
          </span>
        </div>
      </div>

      <div className="flex-1 min-w-0 w-full space-y-1.5">
        {segmentos.map((seg) => {
          const activo = hoverClave === seg.clave;
          return (
            <button
              key={seg.clave}
              type="button"
              aria-pressed={activo}
              onMouseEnter={() => setHoverClave(seg.clave)}
              onMouseLeave={() => setHoverClave(null)}
              onFocus={() => setHoverClave(seg.clave)}
              onBlur={() => setHoverClave(null)}
              onClick={() => setHoverClave(activo ? null : seg.clave)}
              className={`w-full min-w-0 min-h-[36px] flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-md transition-colors text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activo ? 'bg-slate-100 ring-1 ring-slate-300' : 'hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0 flex-1">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                  aria-hidden="true"
                />
                <span className="font-semibold text-slate-800 truncate">{seg.etiqueta}</span>
              </span>
              <span className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                <span className="font-bold text-slate-900">{seg.valorTexto}</span>
                <span className="text-[11px] text-slate-600 w-11 text-right">
                  {seg.porcentaje.toFixed(1)}%
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
