export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export function unwrapPaginatedResults<T>(
  data: PaginatedResponse<T> | T[]
): T[] {
  return Array.isArray(data) ? data : data.results;
}
