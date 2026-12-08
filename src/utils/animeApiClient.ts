import type { AnimeDetailItem, CatalogPageResponse } from '../types';

const CLIENT_CATALOG_CACHE = new Map<string, { data: CatalogPageResponse; ts: number }>();
const CLIENT_DETAIL_CACHE = new Map<number, { data: AnimeDetailItem; ts: number }>();
const LOCAL_CACHE_PREFIX = 'anitrack_cache_v1_';
const CLIENT_TTL_MS = 15 * 60 * 1000;

export interface CatalogQueryParams {
  page?: number;
  perPage?: number;
  search?: string;
  genre?: string;
  format?: string;
  year?: number | null;
  studio?: string;
  status?: string;
  sort?: string;
  refresh?: boolean;
}

function readLocalCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data: T; ts: number };
    if (Date.now() - parsed.ts > 24 * 60 * 60 * 1000) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeLocalCache<T>(key: string, data: T): void {
  try {
    localStorage.setItem(
      LOCAL_CACHE_PREFIX + key,
      JSON.stringify({ data, ts: Date.now() })
    );
  } catch {
    // Ignore localStorage quota exhaustion
  }
}

export async function fetchAnimeCatalog(
  params: CatalogQueryParams
): Promise<CatalogPageResponse> {
  const qs = new URLSearchParams();
  qs.set('page', String(params.page ?? 1));
  qs.set('perPage', String(params.perPage ?? 24));
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.genre && params.genre !== 'ALL') qs.set('genre', params.genre);
  if (params.format && params.format !== 'ALL') qs.set('format', params.format);
  if (params.year) qs.set('year', String(params.year));
  if (params.studio?.trim()) qs.set('studio', params.studio.trim());
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.sort) qs.set('sort', params.sort);
  if (params.refresh) qs.set('refresh', 'true');

  const cacheKey = qs.toString();
  if (!params.refresh) {
    const mem = CLIENT_CATALOG_CACHE.get(cacheKey);
    if (mem && Date.now() - mem.ts < CLIENT_TTL_MS) {
      return mem.data;
    }
  }

  try {
    const res = await fetch(`/api/anime/catalog?${cacheKey}`);
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Catalog request failed (${res.status})`);
    }
    const data = (await res.json()) as CatalogPageResponse;
    CLIENT_CATALOG_CACHE.set(cacheKey, { data, ts: Date.now() });
    if ((params.page ?? 1) <= 2 && !params.search && !params.studio) {
      writeLocalCache(`cat_${cacheKey}`, data);
    }
    return data;
  } catch (err) {
    const fallback = readLocalCache<CatalogPageResponse>(`cat_${cacheKey}`);
    if (fallback) {
      return { ...fallback, cached: true };
    }
    throw err;
  }
}

export async function fetchAnimeDetail(
  externalId: number,
  refresh = false
): Promise<AnimeDetailItem> {
  if (!refresh) {
    const mem = CLIENT_DETAIL_CACHE.get(externalId);
    if (mem && Date.now() - mem.ts < CLIENT_TTL_MS) {
      return mem.data;
    }
  }

  try {
    const res = await fetch(
      `/api/anime/${externalId}${refresh ? '?refresh=true' : ''}`
    );
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Anime detail request failed (${res.status})`);
    }
    const data = (await res.json()) as AnimeDetailItem;
    CLIENT_DETAIL_CACHE.set(externalId, { data, ts: Date.now() });
    writeLocalCache(`detail_${externalId}`, data);
    return data;
  } catch (err) {
    const fallback = readLocalCache<AnimeDetailItem>(`detail_${externalId}`);
    if (fallback) {
      return fallback;
    }
    throw err;
  }
}
