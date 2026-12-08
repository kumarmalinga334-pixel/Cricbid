import React, { useEffect, useState } from 'react';
import { ChevronRight, Play, Plus, Search } from 'lucide-react';
import type {
  AnimeCatalogItem,
  LibraryAnimeEntry,
  NavTab,
  UserProfile,
  UserStats,
} from '../types';
import { fetchAnimeCatalog } from '../utils/animeApiClient';
import { formatWatchDuration, HERO_BANNER_IMAGE } from '../utils/trackerEngine';
import { AnimePoster } from './AnimePoster';

interface HomeViewProps {
  profile: UserProfile | null;
  isAuthenticated: boolean;
  library: LibraryAnimeEntry[];
  stats: UserStats;
  onSignIn: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  onSearchJump: (query: string) => void;
  onSelectAnime: (item: AnimeCatalogItem | LibraryAnimeEntry) => void;
  onQuickIncrementEpisode: (entry: LibraryAnimeEntry) => Promise<void>;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  isAuthenticated,
  library,
  stats,
  onSignIn,
  onNavigate,
  onSearchJump,
  onSelectAnime,
  onQuickIncrementEpisode,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [popularAnime, setPopularAnime] = useState<AnimeCatalogItem[]>([]);
  const [recentCatalog, setRecentCatalog] = useState<AnimeCatalogItem[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingFeed(true);
    setFeedError(null);
    Promise.all([
      fetchAnimeCatalog({ page: 1, perPage: 10, sort: 'POPULAR' }),
      fetchAnimeCatalog({ page: 1, perPage: 10, sort: 'NEWEST' }),
    ])
      .then(([pop, newest]) => {
        if (!active) return;
        setPopularAnime(pop.items);
        setRecentCatalog(newest.items);
      })
      .catch((err) => {
        if (active) {
          setFeedError(err instanceof Error ? err.message : 'Unable to load anime feed.');
        }
      })
      .finally(() => {
        if (active) setLoadingFeed(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const continueWatching = library.filter((item) => item.trackStatus === 'Watching').slice(0, 8);
  const recentlyWatched = [...library]
    .filter((item) => item.lastWatchedAt > 0)
    .sort((a, b) => b.lastWatchedAt - a.lastWatchedAt)
    .slice(0, 8);
  const recentlyAddedUser = [...library]
    .sort((a, b) => b.addedAt - a.addedAt)
    .slice(0, 6);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchJump(searchInput.trim());
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner & Welcome */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-white/10">
        <img
          src={HERO_BANNER_IMAGE}
          alt="Tokyo anime twilight skyline"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0d14] via-[#0a0d14]/80 to-[#0a0d14]/55" />

        <div className="relative z-10 p-5 sm:p-8 space-y-6 text-white">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
                {profile
                  ? `Welcome back, ${profile.username}`
                  : 'Track every episode and minute watched'}
              </h1>
              <p className="text-sm text-slate-300">
                {isAuthenticated
                  ? 'Your anime library and episode watch time sync automatically across devices.'
                  : 'Browse 5,000+ real anime or sign in with Google to save and sync your progress.'}
              </p>
            </div>

            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                Sign In / Create Account
              </button>
            )}
          </div>

          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="flex gap-2 max-w-2xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, Japanese title, studio, genre..."
                className="w-full min-h-[46px] rounded-xl bg-white/10 backdrop-blur-md border border-white/20 pl-10 pr-4 text-sm text-white placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
            <button
              type="submit"
              className="min-h-[46px] px-5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0"
            >
              Search
            </button>
          </form>

          {/* Summary KPI Row */}
          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="rounded-2xl bg-black/40 backdrop-blur-md border border-white/10 p-3.5">
              <div className="text-xs text-slate-300">Anime Watched</div>
              <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold mt-1">
                {stats.totalAnime}
              </div>
            </div>
            <div className="rounded-2xl bg-black/40 backdrop-blur-md border border-white/10 p-3.5">
              <div className="text-xs text-slate-300">Episodes Watched</div>
              <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold mt-1">
                {stats.totalWatchedEpisodes}
              </div>
            </div>
            <div className="rounded-2xl bg-black/40 backdrop-blur-md border border-white/10 p-3.5">
              <div className="text-xs text-slate-300">Total Watch Time</div>
              <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold mt-1">
                {formatWatchDuration(stats.totalWatchMinutes)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Continue Watching */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg sm:text-xl font-bold">Continue Watching</h2>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
          >
            <span>My List</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {continueWatching.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium">No anime in Continue Watching yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add an anime from Discover and mark it as Watching to track your next episode here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 self-start"
            >
              <Plus className="w-4 h-4" />
              <span>Browse Anime</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {continueWatching.map((entry) => {
              const total = entry.totalEpisodes || 0;
              const pct = total > 0 ? Math.round((entry.watchedCount / total) * 100) : 0;
              return (
                <div
                  key={entry.animeKey}
                  className="flex gap-3 p-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] items-center"
                >
                  <button
                    type="button"
                    onClick={() => onSelectAnime(entry)}
                    className="w-16 shrink-0 text-left group"
                  >
                    <AnimePoster
                      src={entry.posterUrl}
                      alt={entry.title}
                      progressPercent={pct}
                    />
                  </button>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectAnime(entry)}
                      className="text-left w-full"
                    >
                      <h3 className="text-sm font-semibold truncate hover:text-rose-500 transition-colors">
                        {entry.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        Ep {entry.watchedCount} / {total || '?'} ·{' '}
                        {formatWatchDuration(entry.watchedMinutes)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onQuickIncrementEpisode(entry)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-500 transition-colors"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>+1 Ep (Ep {entry.watchedCount + 1})</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recently Watched */}
      {recentlyWatched.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg sm:text-xl font-bold">Recently Watched</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3.5">
            {recentlyWatched.map((entry) => {
              const pct =
                entry.totalEpisodes > 0
                  ? Math.round((entry.watchedCount / entry.totalEpisodes) * 100)
                  : 0;
              return (
                <button
                  key={entry.animeKey}
                  type="button"
                  onClick={() => onSelectAnime(entry)}
                  className="group text-left space-y-2"
                >
                  <AnimePoster src={entry.posterUrl} alt={entry.title} progressPercent={pct} />
                  <div>
                    <h3 className="text-xs sm:text-sm font-semibold line-clamp-2 leading-snug group-hover:text-rose-500 transition-colors">
                      {entry.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                      {entry.watchedCount} eps · {formatWatchDuration(entry.watchedMinutes)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Popular Anime */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg sm:text-xl font-bold">Popular Anime</h2>
          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
          >
            <span>Explore 5,000+</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {feedError && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
            {feedError}
          </div>
        )}

        {loadingFeed ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="space-y-2">
                <div className="aspect-[3/4] rounded-2xl bg-slate-200 dark:bg-white/5 animate-pulse" />
                <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-white/5 animate-pulse" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
            {popularAnime.map((item) => (
              <button
                key={item.animeKey}
                type="button"
                onClick={() => onSelectAnime(item)}
                className="group text-left space-y-2"
              >
                <AnimePoster src={item.posterUrl} alt={item.title} />
                <div>
                  <h3 className="text-xs sm:text-sm font-semibold line-clamp-2 leading-snug group-hover:text-rose-500 transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {item.format} · {item.releaseYear || 'TBA'}
                    {item.rating > 0 ? ` · ${item.rating}/100` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Recently Added Anime (User Library + Latest Catalog) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg sm:text-xl font-bold">
            {recentlyAddedUser.length > 0 ? 'Recently Added to Your List' : 'Recently Released Anime'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate(recentlyAddedUser.length > 0 ? 'library' : 'discover')}
            className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
          >
            <span>View All</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
          {(recentlyAddedUser.length > 0 ? recentlyAddedUser : recentCatalog.slice(0, 5)).map(
            (item) => (
              <button
                key={item.animeKey}
                type="button"
                onClick={() => onSelectAnime(item)}
                className="group text-left space-y-2"
              >
                <AnimePoster src={item.posterUrl} alt={item.title} />
                <div>
                  <h3 className="text-xs sm:text-sm font-semibold line-clamp-2 leading-snug group-hover:text-rose-500 transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {'trackStatus' in item ? item.trackStatus : item.format} ·{' '}
                    {item.releaseYear || 'TBA'}
                  </p>
                </div>
              </button>
            )
          )}
        </div>
      </section>
    </div>
  );
};
