/**
 * Utilidades de formateo y estandarización de códigos secuenciales para Pedidos y Presupuestos
 * Notación Secuencial por Año / Fecha:
 * - Formato: YYYY-XXXX (ej: 2026-0001, 2026-0018)
 * - Pedidos y presupuestos comparten la misma numeración secuencial unificada
 */

function extraerAnio(fecha?: string | Date | null): number {
  if (!fecha) return new Date().getFullYear();
  try {
    const d = new Date(fecha);
    const y = d.getFullYear();
    return isNaN(y) ? new Date().getFullYear() : y;
  } catch {
    return new Date().getFullYear();
  }
}

/**
 * Formatea un número secuencial o identificador al formato estándar secuencial: YYYY-0001
 * Si recibe un número (ej: 18), retorna: 2026-0018
 * Si ya viene en formato "2026-0018", lo conserva.
 */
export function formatearCodigo(
  identificador?: string | number | null,
  fecha?: string | Date | null,
  numeroSecuencial?: number | null
): string {
  const anio = extraerAnio(fecha);

  // 1. Prioridad: número secuencial explícito
  const numVal = numeroSecuencial ?? (typeof identificador === 'number' ? identificador : null);
  if (numVal !== null && numVal !== undefined && !isNaN(Number(numVal)) && Number(numVal) > 0) {
    return `${anio}-${String(numVal).padStart(4, '0')}`;
  }

  // 2. Si identificador es un string
  if (typeof identificador === 'string' && identificador.trim()) {
    const str = identificador.trim();

    // Si ya viene con formato YYYY-XXXX (ej: 2026-0018)
    if (/^\d{4}-\d+$/i.test(str)) {
      return str;
    }

    // Si viene con prefijo como "PED-2026-0018" o "PRE-2026-0018"
    const matchPrefijo = str.match(/^(?:PED|PRE)-(\d{4}-\d+)$/i);
    if (matchPrefijo) {
      return matchPrefijo[1];
    }

    // Si viene como "PED-18", "PRE-18", "#18" o "18"
    const matchNum = str.match(/^(?:PED|PRE|#)?\s*(\d+)$/i);
    if (matchNum) {
      const parsed = parseInt(matchNum[1], 10);
      if (!isNaN(parsed) && parsed > 0) {
        return `${anio}-${String(parsed).padStart(4, '0')}`;
      }
    }
  }

  return `${anio}-0001`;
}

// Aliases para compatibilidad homogénea
export function formatearCodigoPedido(
  idOSecuencial?: string | number | null,
  fecha?: string | Date | null,
  numeroSecuencial?: number | null
): string {
  return formatearCodigo(idOSecuencial, fecha, numeroSecuencial);
}

export function formatearCodigoPresupuesto(
  idOSecuencial?: string | number | null,
  numero?: string | null,
  fecha?: string | Date | null,
  numeroSecuencial?: number | null
): string {
  return formatearCodigo(numero ?? idOSecuencial, fecha, numeroSecuencial);
}

interface ParsedCodigoFiltro {
  grupo: 0 | 1;
  num: number;
  hasSlash: 0 | 1;
  sub: number;
  norm: string;
}

function parsearCodigoFiltro(codigo: string): ParsedCodigoFiltro {
  const norm = (codigo || '').trim().toUpperCase();
  const matchFHL = norm.match(/^FHL[-\s]?(\d+)(?:\/(\d+))?(.*)$/i);
  const matchNumSolo = !matchFHL ? norm.match(/^(\d+)(?:\/(\d+))?$/) : null;
  const match = matchFHL || matchNumSolo;

  if (!match) {
    return {
      grupo: 1,
      num: Number.MAX_SAFE_INTEGER,
      hasSlash: 0,
      sub: 0,
      norm,
    };
  }

  const num = parseInt(match[1], 10);
  const hasSlash: 0 | 1 = match[2] !== undefined ? 1 : 0;
  const sub = match[2] !== undefined ? parseInt(match[2], 10) : 0;

  return {
    grupo: 0,
    num: Number.isNaN(num) ? Number.MAX_SAFE_INTEGER : num,
    hasSlash,
    sub: Number.isNaN(sub) ? 0 : sub,
    norm,
  };
}

/**
 * Compara dos códigos de filtro ordenando numéricamente los códigos FHL
 * (ej. FHL-0009 < FHL-161 < FHL-161/2 < FHL-206 < FHL-304 < FHL-506 < FHL-1003/2 < FHL-1005)
 * y dejando ítems manuales o accesorios al final en orden alfanumérico natural.
 */
export function compararCodigoFiltro(codigoA: string, codigoB: string): number {
  const a = parsearCodigoFiltro(codigoA);
  const b = parsearCodigoFiltro(codigoB);

  if (a.grupo !== b.grupo) {
    return a.grupo - b.grupo;
  }

  if (a.grupo === 0) {
    if (a.num !== b.num) {
      return a.num - b.num;
    }
    if (a.hasSlash !== b.hasSlash) {
      return a.hasSlash - b.hasSlash;
    }
    if (a.sub !== b.sub) {
      return a.sub - b.sub;
    }
  }

  return a.norm.localeCompare(b.norm, 'es', { numeric: true, sensitivity: 'base' });
}

/**
 * Devuelve una nueva copia de los ítems ordenados por código de filtro numérico ascendente.
 */
export function ordenarItemsPorCodigoFiltro<T extends { codigo_fhl: string }>(
  items: readonly T[]
): T[] {
  return [...items].sort((a, b) => compararCodigoFiltro(a.codigo_fhl, b.codigo_fhl));
}

/**
 * Indica si un código corresponde a un filtro estándar con prefijo FHL seguido de dígitos.
 */
export function esCodigoFiltroFHL(codigo: string): boolean {
  return /^FHL[-\s]?\d+/i.test((codigo || '').trim());
}
