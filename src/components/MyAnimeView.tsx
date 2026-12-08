import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import {
  ANIME_GENRES,
  TRACK_STATUSES,
  type LibraryAnimeEntry,
  type TrackStatus,
} from '../types';
import { formatWatchDuration } from '../utils/trackerEngine';
import { AnimePoster } from './AnimePoster';

interface MyAnimeViewProps {
  isAuthenticated: boolean;
  library: LibraryAnimeEntry[];
  onSignIn: () => Promise<void>;
  onSelectAnime: (entry: LibraryAnimeEntry) => void;
  onUpdateStatus: (animeKey: string, status: TrackStatus) => Promise<void>;
  onOpenCustomModal: () => void;
  onGoDiscover: () => void;
}

export const MyAnimeView: React.FC<MyAnimeViewProps> = ({
  isAuthenticated,
  library,
  onSignIn,
  onSelectAnime,
  onUpdateStatus,
  onOpenCustomModal,
  onGoDiscover,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TrackStatus>('ALL');
  const [formatFilter, setFormatFilter] = useState<string>('ALL');
  const [genreFilter, setGenreFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const yr = Number(yearFilter);
    return library.filter((entry) => {
      if (statusFilter !== 'ALL' && entry.trackStatus !== statusFilter) return false;
      if (formatFilter !== 'ALL' && entry.format !== formatFilter) return false;
      if (genreFilter !== 'ALL' && !entry.genres.includes(genreFilter)) return false;
      if (yearFilter.trim() && Number.isFinite(yr) && entry.releaseYear !== yr) return false;
      if (q) {
        const hay = `${entry.title} ${entry.japaneseTitle} ${entry.studio} ${entry.genres.join(' ')} ${entry.releaseYear}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [library, search, statusFilter, formatFilter, genreFilter, yearFilter]);

  if (!isAuthenticated) {
    return (
      <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-8 text-center max-w-lg mx-auto my-8 space-y-4">
        <h2 className="font-display text-2xl font-bold">Sign in to view your anime list</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Your personal anime list, individual episode history, custom entries, and watch time sync across all your devices once signed in.
        </p>
        <button
          type="button"
          onClick={() => void onSignIn()}
          className="min-h-[44px] px-6 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 transition-colors"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">My Anime</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {filtered.length} of {library.length} titles
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCustomModal}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Custom Anime</span>
        </button>
      </div>

      {/* Status Segmented Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(['ALL', ...TRACK_STATUSES] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === status
                ? 'bg-rose-600 text-white'
                : 'bg-white dark:bg-[#121722] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            {status === 'ALL' ? 'All' : status}
          </button>
        ))}
      </div>

      {/* Search & Secondary Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, studio, year..."
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] pl-10 pr-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>

        <select
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] px-3.5 text-sm"
        >
          <option value="ALL">All Formats</option>
          <option value="TV">TV Series</option>
          <option value="MOVIE">Movies</option>
          <option value="OVA">OVAs</option>
          <option value="ONA">ONAs</option>
          <option value="SPECIAL">Specials</option>
        </select>

        <select
          value={genreFilter}
          onChange={(e) => setGenreFilter(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] px-3.5 text-sm"
        >
          <option value="ALL">All Genres</option>
          {ANIME_GENRES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <input
          type="number"
          min={1950}
          max={2100}
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          placeholder="Filter by release year"
          className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] px-3.5 text-sm font-mono tabular-nums"
        />
      </div>

      {/* Library Grid */}
      {library.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-8 text-center space-y-3">
          <h3 className="font-display text-lg font-bold">Your anime list is empty</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Explore the catalog of 5,000+ anime or add a custom title to start tracking episodes.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onGoDiscover}
              className="min-h-[44px] px-5 rounded-xl bg-rose-600 text-white text-sm font-semibold"
            >
              Discover Anime
            </button>
            <button
              type="button"
              onClick={onOpenCustomModal}
              className="min-h-[44px] px-5 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold"
            >
              Add Custom Anime
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-8 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No anime match your current filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((entry) => {
            const total = entry.totalEpisodes || 0;
            const pct = total > 0 ? Math.round((entry.watchedCount / total) * 100) : 0;
            return (
              <div
                key={entry.animeKey}
                className="flex gap-3.5 p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722]"
              >
                <button
                  type="button"
                  onClick={() => onSelectAnime(entry)}
                  className="w-20 sm:w-24 shrink-0 group"
                >
                  <AnimePoster
                    src={entry.posterUrl}
                    alt={entry.title}
                    progressPercent={pct}
                  />
                </button>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectAnime(entry)}
                      className="text-left w-full"
                    >
                      <h3 className="font-semibold text-sm sm:text-base line-clamp-1 hover:text-rose-500 transition-colors">
                        {entry.title}
                      </h3>
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {entry.format} · {entry.releaseYear || 'TBA'} · {entry.studio}
                      {entry.isCustom ? ' · Custom' : ''}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-1.5">
                      {entry.watchedCount} / {total || '?'} eps ·{' '}
                      {formatWatchDuration(entry.watchedMinutes)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={entry.trackStatus}
                      onChange={(e) =>
                        void onUpdateStatus(entry.animeKey, e.target.value as TrackStatus)
                      }
                      aria-label={`Change status for ${entry.title}`}
                      className="min-h-[38px] rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-2.5 text-xs font-medium"
                    >
                      {TRACK_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => onSelectAnime(entry)}
                      className="min-h-[38px] px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Episodes
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
