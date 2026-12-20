export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
  limit: number;
}

export function pageParams(rawPage: unknown, rawLimit: unknown, defaultLimit = 12, maxLimit = 50) {
  const page = Math.max(1, Number.parseInt(String(rawPage ?? '1'), 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(String(rawLimit ?? defaultLimit), 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function toPage<T>(items: T[], total: number, page: number, limit: number): Page<T> {
  return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}
