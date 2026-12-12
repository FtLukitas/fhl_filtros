export type QueryParamValue = string | number | boolean | null | undefined;

/**
 * Construye una URL limpia combinando la ruta actual, los query params vigentes
 * y un mapa de actualizaciones. Los valores null, undefined, '' o false se omiten
 * del query string para mantener URLs limpias; true se serializa como '1'.
 */
export function construirUrlQuery(
  pathname: string,
  searchParams: URLSearchParams | { toString(): string },
  updates: Record<string, QueryParamValue>
): string {
  const params = new URLSearchParams(searchParams.toString());
  for (const [key, value] of Object.entries(updates)) {
    if (value === null || value === undefined || value === '' || value === false) {
      params.delete(key);
    } else if (value === true) {
      params.set(key, '1');
    } else {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/**
 * Serializa la URL actual completa (pathname + query string si existe) para
 * comparar antes de hacer router.push y evitar entradas duplicadas en el historial.
 */
export function urlActualConQuery(
  pathname: string,
  searchParams: URLSearchParams | { toString(): string }
): string {
  const qs = searchParams.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
