export const categories = ['API', 'Accessibility', 'Browser'] as const;
export type Category = (typeof categories)[number];
export type Resource = { id: string; title: string; category: Category; minutes: number };
export type Sort = 'id-asc' | 'title-asc' | 'title-desc' | 'minutes-asc' | 'minutes-desc';
export type ResourceQuery = { q: string; category: Category | ''; sort: Sort; page: number };
export const pageSize = 4;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCategory(value: unknown): value is Category {
  return value === 'API' || value === 'Accessibility' || value === 'Browser';
}

// Treat the fetched JSON as an external boundary, even though we own the fixture.
export function parseResources(value: unknown): Resource[] {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !Array.isArray(value.resources) ||
    value.resources.length > 100
  )
    throw new Error('Unsupported resource data');
  const ids = new Set<string>();
  return value.resources.map((row: unknown) => {
    if (
      !isRecord(row) ||
      typeof row.id !== 'string' ||
      !/^R-\d{3}$/.test(row.id) ||
      ids.has(row.id) ||
      typeof row.title !== 'string' ||
      !row.title.trim() ||
      row.title.length > 100 ||
      !isCategory(row.category) ||
      typeof row.minutes !== 'number' ||
      !Number.isInteger(row.minutes) ||
      row.minutes < 1 ||
      row.minutes > 240
    )
      throw new Error('Invalid resource record');
    ids.add(row.id);
    return { id: row.id, title: row.title, category: row.category, minutes: row.minutes };
  });
}

export function readQuery(params: URLSearchParams): ResourceQuery {
  const category = params.get('category');
  const sort = params.get('sort');
  const page = params.get('page') ?? '1';
  return {
    q: (params.get('q') ?? '').trim().slice(0, 80),
    category: isCategory(category) ? category : '',
    sort:
      sort === 'title-asc' ||
      sort === 'title-desc' ||
      sort === 'minutes-asc' ||
      sort === 'minutes-desc'
        ? sort
        : 'id-asc',
    page: /^[1-9]\d{0,3}$/.test(page) ? Number(page) : 1,
  };
}

export function writeQuery(query: ResourceQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.category) params.set('category', query.category);
  if (query.sort !== 'id-asc') params.set('sort', query.sort);
  if (query.page !== 1) params.set('page', String(query.page));
  return params;
}

export function selectResources(resources: Resource[], query: ResourceQuery) {
  const search = query.q.toLowerCase();
  const matching = resources.filter(
    (row) =>
      (!query.category || row.category === query.category) &&
      `${row.id} ${row.title}`.toLowerCase().includes(search),
  );
  matching.sort((a, b) => {
    let primary = 0;
    if (query.sort.startsWith('minutes')) primary = a.minutes - b.minutes;
    if (query.sort.startsWith('title'))
      primary = a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
    if (query.sort.endsWith('desc')) primary *= -1;
    return primary || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
  const pages = Math.max(1, Math.ceil(matching.length / pageSize));
  const page = Math.min(query.page, pages);
  return {
    matching,
    rows: matching.slice((page - 1) * pageSize, page * pageSize),
    page,
    pages,
    count: matching.length,
    minutes: matching.reduce((sum, row) => sum + row.minutes, 0),
  };
}
