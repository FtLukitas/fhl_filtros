import { supabase } from './supabase';

export interface FetchAllRowsOptions {
  select?: string;
  orderBy?: string;
  ascending?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  applyFilter?: (query: any) => any;
}

/**
 * Descarga todos los registros de una tabla de Supabase paginando en lotes de 1000
 * para evitar el límite por defecto de PostgREST y reportar errores explícitamente.
 */
export async function fetchAllRows<T>(
  tableName: string,
  options: FetchAllRowsOptions = {}
): Promise<T[]> {
  const { select = '*', orderBy = 'id', ascending = true, applyFilter } = options;
  const PAGE_SIZE = 1000;
  const acumulado: T[] = [];
  let from = 0;

  while (true) {
    let query = supabase
      .from(tableName)
      .select(select)
      .order(orderBy, { ascending })
      .range(from, from + PAGE_SIZE - 1);

    if (applyFilter) {
      query = applyFilter(query);
    }

    const { data, error } = await query;

    if (error) {
      throw new Error(`Error al consultar ${tableName}: ${error.message}`);
    }

    const lote = (data as T[]) || [];
    acumulado.push(...lote);

    if (lote.length < PAGE_SIZE) {
      break;
    }
    from += PAGE_SIZE;
  }

  return acumulado;
}
