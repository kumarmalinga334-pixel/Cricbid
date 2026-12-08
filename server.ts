import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AnimeCatalogItem,
  AnimeDetailItem,
  AnimeEpisodeInfo,
  AnimeFormat,
  AnimeReleaseStatus,
  CatalogPageResponse,
  CutoffStatus,
} from './src/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const KITSU_ENDPOINT = 'https://kitsu.io/api/edge';
const CUTOFF_DATE = '2026-12-08';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 400;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const catalogCache = new Map<string, CacheEntry<CatalogPageResponse>>();
const detailCache = new Map<number, CacheEntry<AnimeDetailItem>>();

function setBoundedCache<K, V>(map: Map<K, CacheEntry<V>>, key: K, value: V): void {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

interface AniListDate {
  year?: number | null;
  month?: number | null;
  day?: number | null;
}

interface AniListMediaNode {
  id: number;
  idMal?: number | null;
  title?: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
  } | null;
  coverImage?: {
    extraLarge?: string | null;
    large?: string | null;
  } | null;
  bannerImage?: string | null;
  startDate?: AniListDate | null;
  genres?: string[] | null;
  tags?: Array<{ name: string; rank?: number | null }> | null;
  description?: string | null;
  episodes?: number | null;
  duration?: number | null;
  status?: string | null;
  format?: string | null;
  seasonYear?: number | null;
  averageScore?: number | null;
  popularity?: number | null;
  studios?: {
    nodes?: Array<{ name: string; isAnimationStudio?: boolean | null }> | null;
  } | null;
  relations?: {
    edges?: Array<{
      relationType?: string | null;
      node?: { id: number; type?: string | null; format?: string | null } | null;
    }> | null;
  } | null;
  streamingEpisodes?: Array<{ title?: string | null }> | null;
  airingSchedule?: {
    nodes?: Array<{ episode: number; airingAt: number }> | null;
  } | null;
  nextAiringEpisode?: { episode: number; airingAt: number } | null;
}

function formatAniListDate(date?: AniListDate | null): string | null {
  if (!date?.year) return null;
  const y = String(date.year).padStart(4, '0');
  const m = String(date.month || 1).padStart(2, '0');
  const d = String(date.day || 1).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function epochToIsoDate(epochSeconds: number): string {
  return new Date(epochSeconds * 1000).toISOString().slice(0, 10);
}

function classifyCutoff(isoDate: string | null): CutoffStatus {
  if (!isoDate) return 'available_by_cutoff';
  return isoDate <= CUTOFF_DATE ? 'available_by_cutoff' : 'added_after_cutoff';
}

function cleanSynopsis(raw?: string | null): string {
  if (!raw) return 'No synopsis available.';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 3900);
}

function mapFormat(fmt?: string | null): AnimeFormat {
  if (fmt === 'TV' || fmt === 'TV_SHORT') return 'TV';
  if (fmt === 'MOVIE') return 'MOVIE';
  if (fmt === 'OVA') return 'OVA';
  if (fmt === 'ONA') return 'ONA';
  if (fmt === 'SPECIAL') return 'SPECIAL';
  return 'OTHER';
}

function mapReleaseStatus(status?: string | null): AnimeReleaseStatus {
  if (status === 'RELEASING') return 'Airing';
  if (status === 'NOT_YET_RELEASED') return 'Upcoming';
  return 'Completed';
}

function extractGenres(node: AniListMediaNode): string[] {
  const genres = Array.isArray(node.genres) ? [...node.genres] : [];
  const hasIsekaiTag = node.tags?.some(
    (t) => t.name.toLowerCase() === 'isekai' && (t.rank ?? 0) >= 40
  );
  if (hasIsekaiTag && !genres.includes('Isekai')) {
    genres.push('Isekai');
  }
  return genres.slice(0, 15);
}

function extractStudio(node: AniListMediaNode): string {
  const nodes = node.studios?.nodes ?? [];
  const animStudio = nodes.find((s) => s.isAnimationStudio);
  return (animStudio?.name || nodes[0]?.name || 'Unknown Studio').slice(0, 120);
}

function countSeasons(node: AniListMediaNode): number {
  const edges = node.relations?.edges ?? [];
  const relatedSeasonIds = new Set<number>([node.id]);
  for (const edge of edges) {
    if (
      (edge.relationType === 'SEQUEL' || edge.relationType === 'PREQUEL') &&
      edge.node?.type === 'ANIME' &&
      (edge.node?.format === 'TV' || edge.node?.format === 'ONA' || edge.node?.format === 'TV_SHORT')
    ) {
      relatedSeasonIds.add(edge.node.id);
    }
  }
  return Math.max(1, relatedSeasonIds.size);
}

function mapAniListToCatalogItem(node: AniListMediaNode): AnimeCatalogItem {
  const title = (node.title?.english || node.title?.romaji || node.title?.native || 'Untitled Anime').slice(0, 200);
  const japaneseTitle = (node.title?.native || node.title?.romaji || '').slice(0, 200);
  const releaseDate = formatAniListDate(node.startDate);
  const releaseYear = node.seasonYear || node.startDate?.year || 0;
  const format = mapFormat(node.format);
  const avgDuration = node.duration && node.duration > 0 ? node.duration : format === 'MOVIE' ? 95 : 24;

  return {
    animeKey: `anilist-${node.id}`,
    source: 'anilist',
    externalId: node.id,
    title,
    japaneseTitle,
    posterUrl: node.coverImage?.extraLarge || node.coverImage?.large || '',
    bannerUrl: node.bannerImage || '',
    releaseYear,
    releaseDate,
    genres: extractGenres(node),
    synopsis: cleanSynopsis(node.description),
    format,
    status: mapReleaseStatus(node.status),
    studio: extractStudio(node),
    rating: node.averageScore ?? 0,
    totalSeasons: countSeasons(node),
    totalEpisodes: node.episodes ?? 0,
    avgDuration,
    popularity: node.popularity ?? 0,
    cutoffStatus: classifyCutoff(releaseDate),
  };
}

function parseStreamingEpisodeTitle(raw: string, epNum: number): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const match = cleaned.match(/^Episode\s+\d+(?:\.\d+)?\s*[-–:]\s*(.+)$/i);
  if (match && match[1]?.trim()) {
    return match[1].trim().slice(0, 160);
  }
  if (cleaned.toLowerCase() === `episode ${epNum}`) return null;
  return cleaned.slice(0, 160);
}

interface KitsuEpisodeEntry {
  number: number;
  title: string | null;
  duration: number | null;
  airDate: string | null;
}

async function fetchKitsuEpisodeMetadata(anilistId: number): Promise<Map<number, KitsuEpisodeEntry>> {
  const result = new Map<number, KitsuEpisodeEntry>();
  try {
    const mapRes = await fetch(
      `${KITSU_ENDPOINT}/mappings?filter[externalSite]=anilist/anime&filter[externalId]=${anilistId}&include=item`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (!mapRes.ok) return result;
    const mapJson = (await mapRes.json()) as {
      included?: Array<{ id: string; type: string }>;
    };
    const kitsuAnimeId = mapJson.included?.find((item) => item.type === 'anime')?.id;
    if (!kitsuAnimeId) return result;

    // Fetch up to 2 pages (40 episodes) fast; for longer shows AniList streamingEpisodes covers more
    const epRes = await fetch(
      `${KITSU_ENDPOINT}/anime/${kitsuAnimeId}/episodes?page[limit]=20&page[offset]=0&sort=number`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (!epRes.ok) return result;
    const epJson = (await epRes.json()) as {
      data?: Array<{
        attributes?: {
          number?: number | null;
          canonicalTitle?: string | null;
          titles?: { en_us?: string | null; en_jp?: string | null } | null;
          length?: number | null;
          airdate?: string | null;
        };
      }>;
    };

    for (const row of epJson.data ?? []) {
      const num = row.attributes?.number;
      if (!num || num < 1) continue;
      const rawTitle =
        row.attributes?.canonicalTitle ||
        row.attributes?.titles?.en_us ||
        row.attributes?.titles?.en_jp ||
        null;
      const sanitizedTitle =
        rawTitle && !/^episode\s+\d+$/i.test(rawTitle.trim()) ? rawTitle.trim().slice(0, 160) : null;
      result.set(num, {
        number: num,
        title: sanitizedTitle,
        duration: row.attributes?.length && row.attributes.length > 0 ? row.attributes.length : null,
        airDate: row.attributes?.airdate ? row.attributes.airdate.slice(0, 10) : null,
      });
    }
  } catch {
    // Kitsu enrichment is strictly best-effort; never fail anime detail load
  }
  return result;
}

async function queryAniList<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const response = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`AniList API returned ${response.status}: ${text.slice(0, 180)}`);
  }

  const json = (await response.json()) as { data?: T; errors?: Array<{ message: string }> };
  if (json.errors?.length) {
    throw new Error(json.errors[0].message);
  }
  if (!json.data) {
    throw new Error('AniList API returned empty data.');
  }
  return json.data;
}

const CATALOG_MEDIA_FIELDS = `
  id
  idMal
  title { romaji english native }
  coverImage { extraLarge large }
  bannerImage
  startDate { year month day }
  genres
  tags { name rank }
  description(asHtml: false)
  episodes
  duration
  status
  format
  seasonYear
  averageScore
  popularity
  studios(isMain: true) { nodes { name isAnimationStudio } }
  relations { edges { relationType node { id type format } } }
`;

async function fetchCatalogFromApi(params: {
  page: number;
  perPage: number;
  search: string;
  genre: string;
  format: string;
  year: number | null;
  studio: string;
  status: string;
  sort: string;
}): Promise<CatalogPageResponse> {
  const { page, perPage, search, genre, format, year, studio, status, sort } = params;

  // Dedicated Studio search path when studio filter is explicitly provided
  if (studio.trim()) {
    const studioQuery = `
      query ($studio: String, $page: Int, $perPage: Int) {
        Studio(search: $studio) {
          id
          name
          media(page: $page, perPage: $perPage, sort: POPULARITY_DESC, isMain: true) {
            pageInfo { total currentPage lastPage hasNextPage perPage }
            nodes {
              ${CATALOG_MEDIA_FIELDS}
            }
          }
        }
      }
    `;
    const data = await queryAniList<{
      Studio?: {
        id: number;
        name: string;
        media: {
          pageInfo: {
            total: number;
            currentPage: number;
            lastPage: number;
            hasNextPage: boolean;
            perPage: number;
          };
          nodes: AniListMediaNode[];
        };
      } | null;
    }>(studioQuery, { studio: studio.trim(), page, perPage });

    if (!data.Studio) {
      return {
        items: [],
        pageInfo: { total: 0, currentPage: page, lastPage: 1, hasNextPage: false, perPage },
        cutoffDate: CUTOFF_DATE,
        cached: false,
        fetchedAt: new Date().toISOString(),
      };
    }

    let items = data.Studio.media.nodes.map(mapAniListToCatalogItem);
    if (format && format !== 'ALL') {
      items = items.filter((item) => item.format === format);
    }
    if (genre && genre !== 'ALL') {
      items = items.filter((item) => item.genres.includes(genre));
    }
    if (year) {
      items = items.filter((item) => item.releaseYear === year);
    }
    if (status && status !== 'ALL') {
      items = items.filter((item) => item.status === status);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.japaneseTitle.toLowerCase().includes(q)
      );
    }

    return {
      items,
      pageInfo: data.Studio.media.pageInfo,
      cutoffDate: CUTOFF_DATE,
      cached: false,
      fetchedAt: new Date().toISOString(),
      studioMatchName: data.Studio.name,
    };
  }

  const sortMap: Record<string, string[]> = {
    POPULAR: ['POPULARITY_DESC'],
    TRENDING: ['TRENDING_DESC', 'POPULARITY_DESC'],
    RATING: ['SCORE_DESC', 'POPULARITY_DESC'],
    NEWEST: ['START_DATE_DESC', 'POPULARITY_DESC'],
  };

  const statusMap: Record<string, string | undefined> = {
    Airing: 'RELEASING',
    Completed: 'FINISHED',
    Upcoming: 'NOT_YET_RELEASED',
  };

  const variables: Record<string, unknown> = {
    page,
    perPage,
    sort: sortMap[sort] ?? ['POPULARITY_DESC'],
  };

  if (search.trim()) {
    variables.search = search.trim();
  }
  if (genre && genre !== 'ALL') {
    if (genre === 'Isekai') {
      variables.tag_in = ['Isekai'];
    } else {
      variables.genre_in = [genre];
    }
  }
  if (format && format !== 'ALL') {
    variables.format_in = format === 'TV' ? ['TV', 'TV_SHORT'] : [format];
  }
  if (year && year >= 1950 && year <= 2030) {
    variables.seasonYear = year;
  }
  if (status && status !== 'ALL' && statusMap[status]) {
    variables.status = statusMap[status];
  }

  const gql = `
    query (
      $page: Int,
      $perPage: Int,
      $search: String,
      $genre_in: [String],
      $tag_in: [String],
      $format_in: [MediaFormat],
      $seasonYear: Int,
      $status: MediaStatus,
      $sort: [MediaSort]
    ) {
      Page(page: $page, perPage: $perPage) {
        pageInfo { total currentPage lastPage hasNextPage perPage }
        media(
          type: ANIME,
          isAdult: false,
          search: $search,
          genre_in: $genre_in,
          tag_in: $tag_in,
          format_in: $format_in,
          seasonYear: $seasonYear,
          status: $status,
          sort: $sort
        ) {
          ${CATALOG_MEDIA_FIELDS}
        }
      }
    }
  `;

  const data = await queryAniList<{
    Page: {
      pageInfo: {
        total: number;
        currentPage: number;
        lastPage: number;
        hasNextPage: boolean;
        perPage: number;
      };
      media: AniListMediaNode[];
    };
  }>(gql, variables);

  return {
    items: data.Page.media.map(mapAniListToCatalogItem),
    pageInfo: data.Page.pageInfo,
    cutoffDate: CUTOFF_DATE,
    cached: false,
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchAnimeDetailFromApi(externalId: number): Promise<AnimeDetailItem> {
  const gql = `
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        ${CATALOG_MEDIA_FIELDS}
        streamingEpisodes { title }
        airingSchedule(perPage: 50) {
          nodes { episode airingAt }
        }
        nextAiringEpisode { episode airingAt }
      }
    }
  `;

  const [anilistRes, kitsuMap] = await Promise.all([
    queryAniList<{ Media: AniListMediaNode }>(gql, { id: externalId }),
    fetchKitsuEpisodeMetadata(externalId),
  ]);

  const node = anilistRes.Media;
  const base = mapAniListToCatalogItem(node);

  const scheduleMap = new Map<number, string>();
  for (const sched of node.airingSchedule?.nodes ?? []) {
    if (sched.episode && sched.airingAt) {
      scheduleMap.set(sched.episode, epochToIsoDate(sched.airingAt));
    }
  }

  const streamTitles = new Map<number, string | null>();
  (node.streamingEpisodes ?? []).forEach((ep, idx) => {
    const rawTitle = ep.title?.trim() ?? '';
    const epMatch = rawTitle.match(/^Episode\s+(\d+)/i);
    const epNum = epMatch ? Number(epMatch[1]) : idx + 1;
    if (Number.isFinite(epNum) && epNum > 0) {
      streamTitles.set(epNum, parseStreamingEpisodeTitle(rawTitle, epNum));
    }
  });

  // Determine verified episode count without inventing future/unavailable episodes
  let airedEpisodesCount = base.totalEpisodes;
  if (base.status === 'Upcoming') {
    airedEpisodesCount = 0;
  } else if (base.status === 'Airing') {
    const fromNext = node.nextAiringEpisode?.episode ? node.nextAiringEpisode.episode - 1 : 0;
    const fromSchedule = Math.max(
      0,
      ...(node.airingSchedule?.nodes ?? [])
        .filter((n) => epochToIsoDate(n.airingAt) <= CUTOFF_DATE)
        .map((n) => n.episode)
    );
    const fromStreams = streamTitles.size;
    airedEpisodesCount = Math.max(fromNext, fromSchedule, fromStreams);
    if (base.totalEpisodes > 0) {
      airedEpisodesCount = Math.min(airedEpisodesCount || base.totalEpisodes, base.totalEpisodes);
    }
  }

  const knownCount =
    base.status === 'Upcoming'
      ? 0
      : Math.max(base.totalEpisodes, airedEpisodesCount, streamTitles.size, kitsuMap.size);

  const capCount = Math.min(knownCount, 2500);
  const episodes: AnimeEpisodeInfo[] = [];

  for (let epNum = 1; epNum <= capCount; epNum++) {
    const kitsuEp = kitsuMap.get(epNum);
    const airDate = scheduleMap.get(epNum) ?? kitsuEp?.airDate ?? (epNum === 1 ? base.releaseDate : null);
    const title = streamTitles.get(epNum) ?? kitsuEp?.title ?? null;
    const duration = kitsuEp?.duration ?? base.avgDuration;

    // Do not invent future episode air dates or include unverified post-cutoff episodes unless aired/known
    const cutoffStatus = classifyCutoff(airDate);
    episodes.push({
      number: epNum,
      title,
      duration,
      airDate,
      cutoffStatus,
      isCustom: false,
    });
  }

  return {
    ...base,
    episodes,
    airedEpisodesCount,
    lastRefreshedAt: new Date().toISOString(),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, cutoffDate: CUTOFF_DATE, cacheSize: catalogCache.size + detailCache.size });
  });

  app.get('/api/anime/catalog', async (req, res) => {
    try {
      const page = Math.max(1, Math.round(Number(req.query.page) || 1));
      const perPage = Math.min(50, Math.max(6, Math.round(Number(req.query.perPage) || 24)));
      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 120) : '';
      const genre = typeof req.query.genre === 'string' ? req.query.genre.slice(0, 40) : 'ALL';
      const format = typeof req.query.format === 'string' ? req.query.format.slice(0, 20) : 'ALL';
      const yearNum = Number(req.query.year);
      const year = Number.isFinite(yearNum) && yearNum >= 1950 && yearNum <= 2030 ? Math.round(yearNum) : null;
      const studio = typeof req.query.studio === 'string' ? req.query.studio.slice(0, 100) : '';
      const status = typeof req.query.status === 'string' ? req.query.status.slice(0, 20) : 'ALL';
      const sort = typeof req.query.sort === 'string' ? req.query.sort.slice(0, 20) : 'POPULAR';
      const bypassCache = req.query.refresh === 'true';

      const cacheKey = JSON.stringify({ page, perPage, search, genre, format, year, studio, status, sort });
      const cachedEntry = !bypassCache ? catalogCache.get(cacheKey) : undefined;
      if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
        res.json({ ...cachedEntry.value, cached: true });
        return;
      }

      const fresh = await fetchCatalogFromApi({
        page,
        perPage,
        search,
        genre,
        format,
        year,
        studio,
        status,
        sort,
      });

      setBoundedCache(catalogCache, cacheKey, fresh);
      res.json(fresh);
    } catch (error) {
      console.error('Catalog API error:', error);
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Unable to reach anime database API.',
      });
    }
  });

  app.get('/api/anime/:externalId', async (req, res) => {
    try {
      const externalId = Math.round(Number(req.params.externalId));
      if (!Number.isFinite(externalId) || externalId <= 0) {
        res.status(400).json({ error: 'Invalid anime ID.' });
        return;
      }
      const bypassCache = req.query.refresh === 'true';
      const cached = !bypassCache ? detailCache.get(externalId) : undefined;
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.value);
        return;
      }

      const detail = await fetchAnimeDetailFromApi(externalId);
      setBoundedCache(detailCache, externalId, detail);
      res.json(detail);
    } catch (error) {
      console.error('Anime detail API error:', error);
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Failed to load anime details.',
      });
    }
  });

  const server = http.createServer(app);
  const distPath = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distPath, 'index.html');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event !== 'dev' && fs.existsSync(distIndex));

  if (isProd && fs.existsSync(distIndex)) {
    app.use(express.static(distPath));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server },
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ANITRACK server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ANITRACK server:', err);
  process.exit(1);
});
