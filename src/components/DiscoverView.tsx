import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Plus, RefreshCw, Search } from 'lucide-react';
import {
  ANIME_GENRES,
  DATABASE_CUTOFF_DATE,
  type AnimeCatalogItem,
  type LibraryAnimeEntry,
  type TrackStatus,
} from '../types';
import { fetchAnimeCatalog } from '../utils/animeApiClient';
import { AnimePoster } from './AnimePoster';

interface DiscoverViewProps {
  initialSearch?: string;
  libraryMap: Map<string, LibraryAnimeEntry>;
  isAuthenticated: boolean;
  onSignIn: () => Promise<void>;
  onSelectAnime: (item: AnimeCatalogItem) => void;
  onQuickAdd: (item: AnimeCatalogItem, status: TrackStatus) => Promise<void>;
  onOpenCustomModal: () => void;
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  initialSearch = '',
  libraryMap,
  isAuthenticated,
  onSignIn,
  onSelectAnime,
  onQuickAdd,
  onOpenCustomModal,
}) => {
  const [searchMode, setSearchMode] = useState<'title' | 'studio'>('title');
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedQuery, setDebouncedQuery] = useState(initialSearch);
  const [genre, setGenre] = useState('ALL');
  const [format, setFormat] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [year, setYear] = useState('');
  const [sort, setSort] = useState('POPULAR');

  const [items, setItems] = useState<AnimeCatalogItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalAvailable, setTotalAvailable] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [studioMatched, setStudioMatched] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialSearch) {
      setSearchInput(initialSearch);
      setDebouncedQuery(initialSearch);
    }
  }, [initialSearch]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadPage = useCallback(
    async (targetPage: number, append: boolean, bypassCache = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const yearNum = Number(year);
        const res = await fetchAnimeCatalog({
          page: targetPage,
          perPage: 24,
          search: searchMode === 'title' ? debouncedQuery : '',
          studio: searchMode === 'studio' ? debouncedQuery : '',
          genre,
          format,
          status,
          year: year.trim() && Number.isFinite(yearNum) ? yearNum : null,
          sort,
          refresh: bypassCache,
        });

        setItems((prev) => {
          if (!append) return res.items;
          const existing = new Set(prev.map((i) => i.animeKey));
          const merged = [...prev];
          for (const item of res.items) {
            if (!existing.has(item.animeKey)) merged.push(item);
          }
          return merged;
        });
        setPage(res.pageInfo.currentPage);
        setTotalAvailable(res.pageInfo.total);
        setHasNextPage(res.pageInfo.hasNextPage);
        setStudioMatched(res.studioMatchName);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch anime database right now.'
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [searchMode, debouncedQuery, genre, format, status, year, sort]
  );

  useEffect(() => {
    void loadPage(1, false, false);
  }, [loadPage]);

  // Infinite scroll observer
  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !hasNextPage || loading || loadingMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadPage(page + 1, true, false);
        }
      },
      { rootMargin: '300px' }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasNextPage, loading, loadingMore, page, loadPage]);

  const handleQuickAddClick = async (
    e: React.MouseEvent,
    item: AnimeCatalogItem
  ) => {
    e.stopPropagation();
    if (!isAuthenticated) {
      await onSignIn();
      return;
    }
    setAddingKey(item.animeKey);
    try {
      await onQuickAdd(item, 'Plan to Watch');
    } finally {
      setAddingKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Discover Anime</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {totalAvailable > 0
              ? `${totalAvailable.toLocaleString()} verified anime entries`
              : 'Live AniList catalog'}{' '}
            · Cutoff {DATABASE_CUTOFF_DATE}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadPage(1, false, true)}
            disabled={loading}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] px-3 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={onOpenCustomModal}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Custom Anime</span>
          </button>
        </div>
      </div>

      {/* Search & Mode Bar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-1 shrink-0">
            <button
              type="button"
              onClick={() => setSearchMode('title')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                searchMode === 'title'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Title / JP
            </button>
            <button
              type="button"
              onClick={() => setSearchMode('studio')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                searchMode === 'studio'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Studio
            </button>
          </div>

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={
                searchMode === 'studio'
                  ? 'Search studio (e.g. MAPPA, Ufotable, Kyoto Animation, Madhouse)...'
                  : 'Search English or Japanese title...'
              }
              className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            aria-label="Filter by genre"
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] px-3 text-xs sm:text-sm"
          >
            <option value="ALL">All Genres</option>
            {ANIME_GENRES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            aria-label="Filter by format"
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] px-3 text-xs sm:text-sm"
          >
            <option value="ALL">All Formats</option>
            <option value="TV">TV Series</option>
            <option value="MOVIE">Movies</option>
            <option value="OVA">OVA</option>
            <option value="ONA">ONA</option>
            <option value="SPECIAL">Special</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by release status"
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] px-3 text-xs sm:text-sm"
          >
            <option value="ALL">All Air Statuses</option>
            <option value="Airing">Airing</option>
            <option value="Completed">Completed</option>
            <option value="Upcoming">Upcoming</option>
          </select>

          <input
            type="number"
            min={1950}
            max={2030}
            value={year}
            onChange={(e) => setYear(e.target.value)}
            placeholder="Release Year"
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] px-3 text-xs sm:text-sm font-mono tabular-nums"
          />

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort catalog"
            className="col-span-2 sm:col-span-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] px-3 text-xs sm:text-sm"
          >
            <option value="POPULAR">Most Popular</option>
            <option value="TRENDING">Trending</option>
            <option value="RATING">Top Rated</option>
            <option value="NEWEST">Newest</option>
          </select>
        </div>

        {studioMatched && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Showing anime produced by studio <strong>{studioMatched}</strong>
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-rose-600 dark:text-rose-300">{error}</span>
          <button
            type="button"
            onClick={() => void loadPage(1, false, true)}
            className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {/* Catalog Grid */}
      {loading && items.length === 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 12 }, (_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-[3/4] rounded-2xl bg-slate-200 dark:bg-white/5 animate-pulse" />
              <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-white/5 animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-white/5 animate-pulse" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-8 text-center space-y-3">
          <p className="text-sm font-medium">No matching anime found in the catalog.</p>
          <button
            type="button"
            onClick={onOpenCustomModal}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white"
          >
            <Plus className="w-4 h-4" />
            <span>Add Custom Anime</span>
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {items.map((item) => {
              const tracked = libraryMap.get(item.animeKey);
              const isAdding = addingKey === item.animeKey;
              return (
                <div key={item.animeKey} className="flex flex-col justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectAnime(item)}
                    className="group text-left space-y-2"
                  >
                    <AnimePoster
                      src={item.posterUrl}
                      alt={item.title}
                      progressPercent={
                        tracked && tracked.totalEpisodes > 0
                          ? Math.round((tracked.watchedCount / tracked.totalEpisodes) * 100)
                          : undefined
                      }
                    />
                    <div>
                      <h3 className="text-xs sm:text-sm font-semibold line-clamp-2 leading-snug group-hover:text-rose-500 transition-colors">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.format} · {item.releaseYear || 'TBA'} ·{' '}
                        {item.totalEpisodes > 0 ? `${item.totalEpisodes} ep` : 'Ongoing'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.studio}
                        {item.rating > 0 ? ` · ${item.rating}/100` : ''}
                      </p>
                    </div>
                  </button>

                  {tracked ? (
                    <button
                      type="button"
                      onClick={() => onSelectAnime(item)}
                      className="min-h-[36px] w-full inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <Check className="w-3.5 h-3.5 text-rose-500" />
                      <span className="truncate">{tracked.trackStatus}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isAdding}
                      onClick={(e) => void handleQuickAddClick(e, item)}
                      className="min-h-[36px] w-full inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 dark:border-white/15 hover:bg-rose-600 hover:text-white hover:border-rose-600 px-2 text-[11px] font-semibold transition-colors disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isAdding ? 'Adding...' : 'Add to List'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Infinite Scroll Sentinel + Manual Load More */}
          <div ref={loadMoreRef} className="pt-4 flex flex-col items-center gap-3">
            {hasNextPage && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadPage(page + 1, true, false)}
                className="min-h-[44px] px-6 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#121722] text-sm font-semibold hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-60"
              >
                {loadingMore ? 'Loading more anime...' : `Load More (Loaded ${items.length})`}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
