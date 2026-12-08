import React from 'react';
import type { LibraryAnimeEntry, UserStats } from '../types';
import { formatWatchDuration } from '../utils/trackerEngine';

interface StatisticsViewProps {
  stats: UserStats;
  library: LibraryAnimeEntry[];
  isAuthenticated: boolean;
  onSignIn: () => Promise<void>;
  onSelectAnimeKey: (animeKey: string) => void;
}

const STATUS_COLORS: Array<{
  key: keyof Pick<
    UserStats,
    | 'watchingCount'
    | 'completedCount'
    | 'onHoldCount'
    | 'droppedCount'
    | 'planToWatchCount'
  >;
  label: string;
  color: string;
}> = [
  { key: 'watchingCount', label: 'Watching', color: '#e11d48' },
  { key: 'completedCount', label: 'Completed', color: '#0ea5e9' },
  { key: 'onHoldCount', label: 'On Hold', color: '#f59e0b' },
  { key: 'droppedCount', label: 'Dropped', color: '#64748b' },
  { key: 'planToWatchCount', label: 'Plan to Watch', color: '#8b5cf6' },
];

export const StatisticsView: React.FC<StatisticsViewProps> = ({
  stats,
  library,
  isAuthenticated,
  onSignIn,
  onSelectAnimeKey,
}) => {
  if (!isAuthenticated) {
    return (
      <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-8 text-center max-w-lg mx-auto my-8 space-y-4">
        <h2 className="font-display text-2xl font-bold">Personal Watch Statistics</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sign in to track your episodes and view real-time analytics calculated from every watched episode&apos;s exact duration.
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

  // Donut Ring SVG math
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;
  const statusTotal = Math.max(1, stats.totalAnime);

  const topGenres = stats.genreBreakdown.slice(0, 8);
  const maxGenreMinutes = Math.max(
    1,
    ...topGenres.map((g) => g.watchedMinutes || g.animeCount)
  );

  const maxFormatCount = Math.max(1, ...stats.formatBreakdown.map((f) => f.count));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Statistics</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Calculated live from actual durations of unique watched episodes across {library.length} titles.
        </p>
      </div>

      {/* Primary Time & Episode Highlights */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Watch Time</div>
          <div className="font-mono tabular-nums text-2xl font-bold mt-1 text-rose-500">
            {stats.totalHours}h {stats.remainingMinutes}m
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
            {stats.totalWatchMinutes.toLocaleString()} total minutes
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Days Spent</div>
          <div className="font-mono tabular-nums text-2xl font-bold mt-1">
            {stats.totalDays.toFixed(2)} days
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            24h continuous equivalent
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Total Watched Episodes
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold mt-1">
            {stats.totalWatchedEpisodes.toLocaleString()}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
            Avg {stats.avgEpisodesPerAnime} eps / anime
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Anime Added</div>
          <div className="font-mono tabular-nums text-2xl font-bold mt-1">
            {stats.totalAnime}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
            {stats.completedCount} completed
          </div>
        </div>
      </div>

      {/* All Status Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {STATUS_COLORS.map((st) => (
          <div
            key={st.key}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">{st.label}</span>
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: st.color }}
              />
            </div>
            <div className="font-mono tabular-nums text-xl font-bold mt-1">
              {stats[st.key]}
            </div>
          </div>
        ))}
      </div>

      {/* Favorites Spotlight: Most-Watched Genre & Most-Watched Anime */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Most-Watched Genre</div>
          {stats.mostWatchedGenre ? (
            <>
              <div className="font-display text-xl font-bold">
                {stats.mostWatchedGenre.genre}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {stats.mostWatchedGenre.episodes} episodes ·{' '}
                {formatWatchDuration(stats.mostWatchedGenre.minutes)}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500">No watched episodes yet</div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Most-Watched Anime</div>
          {stats.mostWatchedAnime ? (
            <>
              <button
                type="button"
                onClick={() => onSelectAnimeKey(stats.mostWatchedAnime!.animeKey)}
                className="font-display text-xl font-bold text-left hover:text-rose-500 transition-colors line-clamp-1"
              >
                {stats.mostWatchedAnime.title}
              </button>
              <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {stats.mostWatchedAnime.watchedEpisodes} episodes ·{' '}
                {formatWatchDuration(stats.mostWatchedAnime.watchedMinutes)}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-500">No watched episodes yet</div>
          )}
        </div>
      </div>

      {/* Modern Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Donut Chart: Library Breakdown */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-5 space-y-4">
          <h2 className="font-display text-base font-bold">Library Status Distribution</h2>
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative w-40 h-40 shrink-0">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="16"
                  className="text-slate-200 dark:text-white/10"
                />
                {stats.totalAnime > 0 &&
                  STATUS_COLORS.map((seg) => {
                    const count = stats[seg.key];
                    if (count <= 0) return null;
                    const dashLength = (count / statusTotal) * circumference;
                    const dashOffset = -cumulativeOffset;
                    cumulativeOffset += dashLength;
                    return (
                      <circle
                        key={seg.key}
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="16"
                        strokeDasharray={`${dashLength} ${circumference - dashLength}`}
                        strokeDashoffset={dashOffset}
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono tabular-nums text-xl font-bold">
                  {stats.totalAnime}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Titles</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2">
              {STATUS_COLORS.map((seg) => {
                const count = stats[seg.key];
                const pct = stats.totalAnime > 0 ? Math.round((count / stats.totalAnime) * 100) : 0;
                return (
                  <div key={seg.key} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span>{seg.label}</span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Genre Watch Time Bar Chart */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-5 space-y-4">
          <h2 className="font-display text-base font-bold">Top Genres by Watch Time</h2>
          {topGenres.length === 0 ? (
            <p className="text-sm text-slate-500">
              Add anime to your library to see your genre distribution.
            </p>
          ) : (
            <div className="space-y-3">
              {topGenres.map((g) => {
                const val = g.watchedMinutes || g.animeCount;
                const widthPct = Math.max(6, Math.round((val / maxGenreMinutes) * 100));
                return (
                  <div key={g.genre} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{g.genre}</span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {g.watchedEpisodes} eps · {formatWatchDuration(g.watchedMinutes)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-sky-500 transition-[width] duration-200"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Format Distribution */}
      {stats.formatBreakdown.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-5 space-y-4">
          <h2 className="font-display text-base font-bold">Format Breakdown</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {stats.formatBreakdown.map((item) => {
              const pct = Math.round((item.count / maxFormatCount) * 100);
              return (
                <div key={item.format} className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{item.format}</span>
                    <span className="font-mono tabular-nums">{item.count}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-rose-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
