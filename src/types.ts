export type TrackStatus =
  | 'Watching'
  | 'Completed'
  | 'On Hold'
  | 'Dropped'
  | 'Plan to Watch';

export type AnimeFormat = 'TV' | 'MOVIE' | 'OVA' | 'ONA' | 'SPECIAL' | 'OTHER';

export type AnimeReleaseStatus = 'Airing' | 'Completed' | 'Upcoming';

export type CutoffStatus = 'available_by_cutoff' | 'added_after_cutoff' | 'custom';

export type NavTab = 'home' | 'library' | 'discover' | 'stats' | 'profile';

export type ThemeMode = 'dark' | 'light';

export const DATABASE_CUTOFF_DATE = '2026-12-08';

export const ANIME_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Isekai',
  'Mecha',
  'Music',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
] as const;

export const TRACK_STATUSES: TrackStatus[] = [
  'Watching',
  'Completed',
  'On Hold',
  'Dropped',
  'Plan to Watch',
];

export interface AnimeEpisodeInfo {
  number: number;
  title: string | null;
  duration: number;
  airDate: string | null;
  cutoffStatus: CutoffStatus;
  isCustom: boolean;
}

export interface AnimeCatalogItem {
  animeKey: string;
  source: 'anilist' | 'custom';
  externalId: number;
  title: string;
  japaneseTitle: string;
  posterUrl: string;
  bannerUrl: string;
  releaseYear: number;
  releaseDate: string | null;
  genres: string[];
  synopsis: string;
  format: AnimeFormat;
  status: AnimeReleaseStatus;
  studio: string;
  rating: number;
  totalSeasons: number;
  totalEpisodes: number;
  avgDuration: number;
  popularity: number;
  cutoffStatus: CutoffStatus;
}

export interface AnimeDetailItem extends AnimeCatalogItem {
  episodes: AnimeEpisodeInfo[];
  airedEpisodesCount: number;
  lastRefreshedAt: string;
}

export interface CatalogPageResponse {
  items: AnimeCatalogItem[];
  pageInfo: {
    total: number;
    currentPage: number;
    lastPage: number;
    hasNextPage: boolean;
    perPage: number;
  };
  cutoffDate: string;
  cached: boolean;
  fetchedAt: string;
  studioMatchName?: string;
}

export interface WatchedEpisodeRecord {
  /** Exact duration in minutes recorded when marked watched (or updated). */
  d: number;
  /** Optional watch date (YYYY-MM-DD) or null. */
  w: string | null;
}

export interface EpisodeOverrideRecord {
  title?: string;
  duration?: number;
  airDate?: string | null;
  isCustom?: boolean;
  cutoffStatus?: CutoffStatus;
}

export interface LibraryAnimeEntry {
  animeKey: string;
  ownerId: string;
  source: 'anilist' | 'custom';
  externalId: number;
  title: string;
  japaneseTitle: string;
  posterUrl: string;
  releaseYear: number;
  genres: string[];
  synopsis: string;
  format: AnimeFormat;
  status: AnimeReleaseStatus;
  studio: string;
  rating: number;
  totalSeasons: number;
  totalEpisodes: number;
  avgDuration: number;
  trackStatus: TrackStatus;
  isCustom: boolean;
  cutoffStatus: CutoffStatus;
  lastRefreshedAt: string;
  watchedEpisodes: Record<string, WatchedEpisodeRecord>;
  episodeOverrides: Record<string, EpisodeOverrideRecord>;
  watchedCount: number;
  watchedMinutes: number;
  lastWatchedAt: number;
  addedAt: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  username: string;
  email: string;
  avatarUrl: string;
  theme: ThemeMode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GenreStatItem {
  genre: string;
  animeCount: number;
  watchedEpisodes: number;
  watchedMinutes: number;
}

export interface UserStats {
  totalAnime: number;
  completedCount: number;
  watchingCount: number;
  onHoldCount: number;
  droppedCount: number;
  planToWatchCount: number;
  totalWatchedEpisodes: number;
  totalWatchMinutes: number;
  totalHours: number;
  remainingMinutes: number;
  totalDays: number;
  avgEpisodesPerAnime: number;
  mostWatchedGenre: { genre: string; episodes: number; minutes: number } | null;
  mostWatchedAnime: {
    animeKey: string;
    title: string;
    watchedEpisodes: number;
    watchedMinutes: number;
  } | null;
  genreBreakdown: GenreStatItem[];
  formatBreakdown: { format: string; count: number }[];
}

export interface MergedEpisodeRow {
  number: number;
  title: string | null;
  duration: number;
  airDate: string | null;
  cutoffStatus: CutoffStatus;
  isCustom: boolean;
  watched: boolean;
  watchDate: string | null;
}
