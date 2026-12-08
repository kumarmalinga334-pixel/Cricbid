import type {
  AnimeDetailItem,
  AnimeEpisodeInfo,
  EpisodeOverrideRecord,
  LibraryAnimeEntry,
  MergedEpisodeRow,
  UserStats,
  WatchedEpisodeRecord,
} from '../types';

export const AVATAR_PRESETS = [
  '/src/assets/images/avatar_preset_oni_1796734279424.jpg',
  '/src/assets/images/avatar_preset_kitsune_1796734280730.jpg',
  '/src/assets/images/avatar_preset_mecha_1796734281980.jpg',
] as const;

export const CUSTOM_POSTER_DEFAULT =
  '/src/assets/images/custom_poster_placeholder_1796734280537.jpg';

export const HERO_BANNER_IMAGE =
  '/src/assets/images/hero_anime_cinema_1796734279738.jpg';

export const APP_ICON_IMAGE =
  '/src/assets/images/anitrack_app_icon_1796734280906.jpg';

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function sanitizeString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

/**
 * Recomputes exact watched episode count and exact total watch minutes
 * from unique episode keys in watchedEpisodes. Never double-counts.
 */
export function computeWatchedTotals(
  watchedEpisodes: Record<string, WatchedEpisodeRecord>
): { watchedCount: number; watchedMinutes: number } {
  let watchedCount = 0;
  let watchedMinutes = 0;
  const seen = new Set<string>();

  for (const [epKey, record] of Object.entries(watchedEpisodes)) {
    if (!epKey || seen.has(epKey)) continue;
    seen.add(epKey);
    const dur = clampNumber(Number(record?.d) || 0, 1, 600);
    watchedCount += 1;
    watchedMinutes += dur;
  }

  return { watchedCount, watchedMinutes };
}

export function formatWatchDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h 0m`;
  return `${hours}h ${mins}m`;
}

export function computeUserStats(library: LibraryAnimeEntry[]): UserStats {
  let completedCount = 0;
  let watchingCount = 0;
  let onHoldCount = 0;
  let droppedCount = 0;
  let planToWatchCount = 0;
  let totalWatchedEpisodes = 0;
  let totalWatchMinutes = 0;

  const genreMap = new Map<
    string,
    { animeCount: number; watchedEpisodes: number; watchedMinutes: number }
  >();
  const formatMap = new Map<string, number>();

  let mostWatchedAnime: UserStats['mostWatchedAnime'] = null;

  for (const entry of library) {
    if (entry.trackStatus === 'Completed') completedCount += 1;
    else if (entry.trackStatus === 'Watching') watchingCount += 1;
    else if (entry.trackStatus === 'On Hold') onHoldCount += 1;
    else if (entry.trackStatus === 'Dropped') droppedCount += 1;
    else if (entry.trackStatus === 'Plan to Watch') planToWatchCount += 1;

    // Recompute defensively from watchedEpisodes so statistics are always exact
    const { watchedCount, watchedMinutes } = computeWatchedTotals(
      entry.watchedEpisodes ?? {}
    );
    totalWatchedEpisodes += watchedCount;
    totalWatchMinutes += watchedMinutes;

    if (
      watchedCount > 0 &&
      (!mostWatchedAnime ||
        watchedCount > mostWatchedAnime.watchedEpisodes ||
        (watchedCount === mostWatchedAnime.watchedEpisodes &&
          watchedMinutes > mostWatchedAnime.watchedMinutes))
    ) {
      mostWatchedAnime = {
        animeKey: entry.animeKey,
        title: entry.title,
        watchedEpisodes: watchedCount,
        watchedMinutes,
      };
    }

    const fmt = entry.format || 'OTHER';
    formatMap.set(fmt, (formatMap.get(fmt) ?? 0) + 1);

    for (const genre of entry.genres ?? []) {
      const existing = genreMap.get(genre) ?? {
        animeCount: 0,
        watchedEpisodes: 0,
        watchedMinutes: 0,
      };
      existing.animeCount += 1;
      existing.watchedEpisodes += watchedCount;
      existing.watchedMinutes += watchedMinutes;
      genreMap.set(genre, existing);
    }
  }

  const totalAnime = library.length;
  const totalHours = Math.floor(totalWatchMinutes / 60);
  const remainingMinutes = totalWatchMinutes % 60;
  const totalDays = Number((totalWatchMinutes / 1440).toFixed(2));
  const avgEpisodesPerAnime =
    totalAnime > 0 ? Number((totalWatchedEpisodes / totalAnime).toFixed(1)) : 0;

  const genreBreakdown = Array.from(genreMap.entries())
    .map(([genre, stats]) => ({
      genre,
      animeCount: stats.animeCount,
      watchedEpisodes: stats.watchedEpisodes,
      watchedMinutes: stats.watchedMinutes,
    }))
    .sort((a, b) => b.watchedMinutes - a.watchedMinutes || b.animeCount - a.animeCount);

  const topGenre = genreBreakdown.find((g) => g.watchedEpisodes > 0) ?? genreBreakdown[0] ?? null;

  const mostWatchedGenre = topGenre
    ? {
        genre: topGenre.genre,
        episodes: topGenre.watchedEpisodes,
        minutes: topGenre.watchedMinutes,
      }
    : null;

  const formatBreakdown = Array.from(formatMap.entries())
    .map(([format, count]) => ({ format, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalAnime,
    completedCount,
    watchingCount,
    onHoldCount,
    droppedCount,
    planToWatchCount,
    totalWatchedEpisodes,
    totalWatchMinutes,
    totalHours,
    remainingMinutes,
    totalDays,
    avgEpisodesPerAnime,
    mostWatchedGenre,
    mostWatchedAnime,
    genreBreakdown,
    formatBreakdown,
  };
}

/**
 * Merges API episode list, user overrides/additions, and watched episode records
 * into an ordered episode list without inventing fake titles or air dates.
 */
export function buildMergedEpisodes(
  entry: LibraryAnimeEntry | null,
  apiDetail: AnimeDetailItem | null
): MergedEpisodeRow[] {
  const episodeMap = new Map<number, AnimeEpisodeInfo>();
  const defaultDuration = entry?.avgDuration || apiDetail?.avgDuration || 24;

  // 1. Seed from API detail if available
  if (apiDetail?.episodes) {
    for (const ep of apiDetail.episodes) {
      episodeMap.set(ep.number, { ...ep });
    }
  } else if (entry && !entry.isCustom && entry.totalEpisodes > 0) {
    // Offline/library-only fallback before detail API loads: preserve known episode numbers without fake titles
    const maxCap = Math.min(entry.totalEpisodes, 2500);
    for (let i = 1; i <= maxCap; i++) {
      episodeMap.set(i, {
        number: i,
        title: null,
        duration: defaultDuration,
        airDate: null,
        cutoffStatus: entry.cutoffStatus,
        isCustom: false,
      });
    }
  } else if (entry?.isCustom && entry.totalEpisodes > 0) {
    const maxCap = Math.min(entry.totalEpisodes, 2500);
    for (let i = 1; i <= maxCap; i++) {
      episodeMap.set(i, {
        number: i,
        title: null,
        duration: defaultDuration,
        airDate: null,
        cutoffStatus: 'custom',
        isCustom: true,
      });
    }
  }

  // 2. Apply user episodeOverrides (custom episodes or edited titles/durations/airDates)
  if (entry?.episodeOverrides) {
    for (const [key, override] of Object.entries(entry.episodeOverrides)) {
      const epNum = Number(key);
      if (!Number.isFinite(epNum) || epNum < 1) continue;
      const existing = episodeMap.get(epNum);
      episodeMap.set(epNum, {
        number: epNum,
        title:
          override.title !== undefined
            ? override.title || null
            : existing?.title ?? null,
        duration:
          override.duration !== undefined
            ? clampNumber(override.duration, 1, 600)
            : existing?.duration ?? defaultDuration,
        airDate:
          override.airDate !== undefined
            ? override.airDate
            : existing?.airDate ?? null,
        cutoffStatus:
          override.cutoffStatus ??
          existing?.cutoffStatus ??
          (override.isCustom ? 'custom' : 'available_by_cutoff'),
        isCustom: override.isCustom ?? existing?.isCustom ?? false,
      });
    }
  }

  // 3. Ensure any previously watched episode number remains visible even if metadata changed
  if (entry?.watchedEpisodes) {
    for (const [key, watchedRec] of Object.entries(entry.watchedEpisodes)) {
      const epNum = Number(key);
      if (!Number.isFinite(epNum) || epNum < 1) continue;
      if (!episodeMap.has(epNum)) {
        episodeMap.set(epNum, {
          number: epNum,
          title: null,
          duration: clampNumber(watchedRec.d || defaultDuration, 1, 600),
          airDate: null,
          cutoffStatus: entry.isCustom ? 'custom' : 'available_by_cutoff',
          isCustom: entry.isCustom,
        });
      }
    }
  }

  return Array.from(episodeMap.values())
    .sort((a, b) => a.number - b.number)
    .map((ep) => {
      const watchedRec = entry?.watchedEpisodes?.[String(ep.number)];
      return {
        ...ep,
        watched: Boolean(watchedRec),
        watchDate: watchedRec?.w ?? null,
      };
    });
}

export async function compressImageToDataUrl(
  file: File,
  maxWidth: number,
  maxHeight: number,
  maxBytes = 55000
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.82;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > maxBytes && quality > 0.35) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    if (dataUrl.length > 64000) {
      throw new Error('Image is still too large after compression. Choose a smaller image.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function sanitizeOverridesForFirestore(
  overrides: Record<string, EpisodeOverrideRecord>
): Record<string, EpisodeOverrideRecord> {
  const clean: Record<string, EpisodeOverrideRecord> = {};
  for (const [key, val] of Object.entries(overrides)) {
    if (!/^\d+$/.test(key)) continue;
    clean[key] = {
      ...(val.title !== undefined ? { title: sanitizeString(val.title, 160) } : {}),
      ...(val.duration !== undefined
        ? { duration: clampNumber(Number(val.duration), 1, 600) }
        : {}),
      ...(val.airDate !== undefined ? { airDate: val.airDate ? val.airDate.slice(0, 20) : null } : {}),
      ...(val.isCustom !== undefined ? { isCustom: Boolean(val.isCustom) } : {}),
      ...(val.cutoffStatus !== undefined ? { cutoffStatus: val.cutoffStatus } : {}),
    };
  }
  return clean;
}
