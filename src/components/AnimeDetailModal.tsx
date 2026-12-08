import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCheck,
  CheckSquare,
  Clock,
  Edit3,
  Plus,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import {
  DATABASE_CUTOFF_DATE,
  TRACK_STATUSES,
  type AnimeCatalogItem,
  type AnimeDetailItem,
  type LibraryAnimeEntry,
  type MergedEpisodeRow,
  type TrackStatus,
} from '../types';
import { fetchAnimeDetail } from '../utils/animeApiClient';
import { buildMergedEpisodes, formatWatchDuration } from '../utils/trackerEngine';
import { AnimePoster } from './AnimePoster';

interface AnimeDetailModalProps {
  anime: AnimeCatalogItem | LibraryAnimeEntry;
  libraryEntry: LibraryAnimeEntry | null;
  isAuthenticated: boolean;
  onSignIn: () => Promise<void>;
  onClose: () => void;
  onAddToLibrary: (
    item: AnimeCatalogItem,
    status: TrackStatus,
    initialEpisode: number,
    episodes?: AnimeDetailItem['episodes']
  ) => Promise<void>;
  onRemoveFromLibrary: (animeKey: string) => Promise<void>;
  onUpdateStatus: (animeKey: string, status: TrackStatus) => Promise<void>;
  onToggleEpisode: (
    animeKey: string,
    epNum: number,
    duration: number,
    watchDate: string | null
  ) => Promise<void>;
  onSetMultipleEpisodes: (
    animeKey: string,
    episodes: Array<{ number: number; duration: number }>,
    watched: boolean
  ) => Promise<void>;
  onMarkAllPrevious: (
    animeKey: string,
    upToEpisode: number,
    episodes: Array<{ number: number; duration: number }>
  ) => Promise<void>;
  onSetCurrentEpisode: (
    animeKey: string,
    targetEpisode: number,
    episodes: Array<{ number: number; duration: number }>,
    avgDuration: number
  ) => Promise<void>;
  onMarkCompleted: (
    animeKey: string,
    episodes: Array<{ number: number; duration: number }>
  ) => Promise<void>;
  onUpsertEpisodeInfo: (
    animeKey: string,
    epNum: number,
    patch: { title?: string; duration?: number; airDate?: string | null; isCustom?: boolean }
  ) => Promise<void>;
  onRefreshFromApi: (animeKey: string) => Promise<AnimeDetailItem | null>;
}

const EPISODES_PER_PAGE = 50;

export const AnimeDetailModal: React.FC<AnimeDetailModalProps> = ({
  anime,
  libraryEntry,
  isAuthenticated,
  onSignIn,
  onClose,
  onAddToLibrary,
  onRemoveFromLibrary,
  onUpdateStatus,
  onToggleEpisode,
  onSetMultipleEpisodes,
  onMarkAllPrevious,
  onSetCurrentEpisode,
  onMarkCompleted,
  onUpsertEpisodeInfo,
  onRefreshFromApi,
}) => {
  const [apiDetail, setApiDetail] = useState<AnimeDetailItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Add to list form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [addStatus, setAddStatus] = useState<TrackStatus>('Watching');
  const [addStartEpisode, setAddStartEpisode] = useState(0);

  // Edit Progress panel
  const [showEditProgress, setShowEditProgress] = useState(false);
  const [manualEpisodeInput, setManualEpisodeInput] = useState<string>('');

  // Multi-select episode mode
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedEpisodes, setSelectedEpisodes] = useState<Set<number>>(new Set());

  // Add missing episode modal/inline form
  const [showAddEpisodeForm, setShowAddEpisodeForm] = useState(false);
  const [newEpNumber, setNewEpNumber] = useState('');
  const [newEpTitle, setNewEpTitle] = useState('');
  const [newEpDuration, setNewEpDuration] = useState('');
  const [newEpAirDate, setNewEpAirDate] = useState('');

  // Inline edit episode form
  const [editingEp, setEditingEp] = useState<MergedEpisodeRow | null>(null);
  const [editEpTitle, setEditEpTitle] = useState('');
  const [editEpDuration, setEditEpDuration] = useState('');
  const [editEpAirDate, setEditEpAirDate] = useState('');
  const [editWatchDate, setEditWatchDate] = useState('');

  // Pagination for long-running shows (100+ episodes)
  const [epPage, setEpPage] = useState(1);

  const isCustom = anime.source === 'custom' || libraryEntry?.isCustom === true;
  const externalId = anime.externalId;

  useEffect(() => {
    let active = true;
    if (isCustom || !externalId) {
      setApiDetail(null);
      return;
    }
    setLoadingDetail(true);
    setDetailError(null);
    fetchAnimeDetail(externalId, false)
      .then((data) => {
        if (active) setApiDetail(data);
      })
      .catch((err) => {
        if (active) {
          setDetailError(
            err instanceof Error ? err.message : 'Unable to fetch episode details.'
          );
        }
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [externalId, isCustom]);

  const activeMeta = useMemo(() => {
    return {
      title: libraryEntry?.title || apiDetail?.title || anime.title,
      japaneseTitle:
        libraryEntry?.japaneseTitle || apiDetail?.japaneseTitle || anime.japaneseTitle,
      posterUrl: libraryEntry?.posterUrl || apiDetail?.posterUrl || anime.posterUrl,
      releaseYear: libraryEntry?.releaseYear || apiDetail?.releaseYear || anime.releaseYear,
      genres: libraryEntry?.genres?.length
        ? libraryEntry.genres
        : apiDetail?.genres?.length
        ? apiDetail.genres
        : anime.genres,
      synopsis: libraryEntry?.synopsis || apiDetail?.synopsis || anime.synopsis,
      format: libraryEntry?.format || apiDetail?.format || anime.format,
      status: apiDetail?.status || libraryEntry?.status || anime.status,
      studio: libraryEntry?.studio || apiDetail?.studio || anime.studio,
      rating: apiDetail?.rating || libraryEntry?.rating || anime.rating,
      totalSeasons: apiDetail?.totalSeasons || libraryEntry?.totalSeasons || anime.totalSeasons,
      totalEpisodes: Math.max(
        libraryEntry?.totalEpisodes ?? 0,
        apiDetail?.totalEpisodes ?? 0,
        anime.totalEpisodes ?? 0
      ),
      avgDuration: libraryEntry?.avgDuration || apiDetail?.avgDuration || anime.avgDuration || 24,
      cutoffStatus: apiDetail?.cutoffStatus || libraryEntry?.cutoffStatus || anime.cutoffStatus,
    };
  }, [anime, apiDetail, libraryEntry]);

  const mergedEpisodes = useMemo(
    () => buildMergedEpisodes(libraryEntry, apiDetail),
    [libraryEntry, apiDetail]
  );

  useEffect(() => {
    if (libraryEntry) {
      setManualEpisodeInput(String(libraryEntry.watchedCount));
    }
  }, [libraryEntry?.watchedCount]);

  const totalEpPages = Math.max(1, Math.ceil(mergedEpisodes.length / EPISODES_PER_PAGE));
  const pagedEpisodes = useMemo(() => {
    const start = (epPage - 1) * EPISODES_PER_PAGE;
    return mergedEpisodes.slice(start, start + EPISODES_PER_PAGE);
  }, [mergedEpisodes, epPage]);

  const nextUnwatchedEp = useMemo(
    () => mergedEpisodes.find((ep) => !ep.watched) ?? null,
    [mergedEpisodes]
  );

  const progressPercent = useMemo(() => {
    const total = Math.max(activeMeta.totalEpisodes, mergedEpisodes.length);
    if (!libraryEntry || total <= 0) return 0;
    return Math.round((libraryEntry.watchedCount / total) * 100);
  }, [libraryEntry, activeMeta.totalEpisodes, mergedEpisodes.length]);

  const handleRefreshEpisodes = async () => {
    if (isCustom || !externalId) return;
    setRefreshing(true);
    setDetailError(null);
    try {
      if (libraryEntry) {
        const updated = await onRefreshFromApi(libraryEntry.animeKey);
        if (updated) setApiDetail(updated);
      } else {
        const fresh = await fetchAnimeDetail(externalId, true);
        setApiDetail(fresh);
      }
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Failed to refresh episodes.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleAddConfirm = async () => {
    if (!isAuthenticated) {
      await onSignIn();
      return;
    }
    setBusyAction(true);
    try {
      const catalogItem: AnimeCatalogItem = apiDetail ?? {
        animeKey: anime.animeKey,
        source: anime.source,
        externalId: anime.externalId,
        title: activeMeta.title,
        japaneseTitle: activeMeta.japaneseTitle,
        posterUrl: activeMeta.posterUrl,
        bannerUrl: 'bannerUrl' in anime ? anime.bannerUrl : '',
        releaseYear: activeMeta.releaseYear,
        releaseDate: 'releaseDate' in anime ? anime.releaseDate : null,
        genres: activeMeta.genres,
        synopsis: activeMeta.synopsis,
        format: activeMeta.format,
        status: activeMeta.status,
        studio: activeMeta.studio,
        rating: activeMeta.rating,
        totalSeasons: activeMeta.totalSeasons,
        totalEpisodes: activeMeta.totalEpisodes,
        avgDuration: activeMeta.avgDuration,
        popularity: 'popularity' in anime ? anime.popularity : 0,
        cutoffStatus: activeMeta.cutoffStatus,
      };
      const initCount =
        addStatus === 'Completed' && mergedEpisodes.length > 0
          ? mergedEpisodes.length
          : addStartEpisode;
      await onAddToLibrary(catalogItem, addStatus, initCount, apiDetail?.episodes);
      setShowAddForm(false);
    } finally {
      setBusyAction(false);
    }
  };

  const handleContinueWatching = async () => {
    if (!libraryEntry) return;
    setBusyAction(true);
    try {
      if (nextUnwatchedEp) {
        await onToggleEpisode(
          libraryEntry.animeKey,
          nextUnwatchedEp.number,
          nextUnwatchedEp.duration,
          new Date().toISOString().slice(0, 10)
        );
      } else {
        const nextNum = mergedEpisodes.length + 1;
        await onToggleEpisode(
          libraryEntry.animeKey,
          nextNum,
          activeMeta.avgDuration,
          new Date().toISOString().slice(0, 10)
        );
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleMarkAllCompleted = async () => {
    if (!libraryEntry) return;
    setBusyAction(true);
    try {
      const list =
        mergedEpisodes.length > 0
          ? mergedEpisodes.map((e) => ({ number: e.number, duration: e.duration }))
          : Array.from(
              { length: Math.max(1, activeMeta.totalEpisodes || 1) },
              (_, i) => ({ number: i + 1, duration: activeMeta.avgDuration })
            );
      await onMarkCompleted(libraryEntry.animeKey, list);
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddMissingEpisodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!libraryEntry) return;
    const epNum = Math.max(1, Math.round(Number(newEpNumber)));
    if (!Number.isFinite(epNum)) return;
    const dur = Math.max(1, Math.round(Number(newEpDuration) || activeMeta.avgDuration));
    setBusyAction(true);
    try {
      await onUpsertEpisodeInfo(libraryEntry.animeKey, epNum, {
        title: newEpTitle.trim(),
        duration: dur,
        airDate: newEpAirDate.trim() || null,
        isCustom: true,
      });
      setShowAddEpisodeForm(false);
      setNewEpNumber('');
      setNewEpTitle('');
      setNewEpDuration('');
      setNewEpAirDate('');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveEditedEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!libraryEntry || !editingEp) return;
    const dur = Math.max(1, Math.round(Number(editEpDuration) || editingEp.duration));
    setBusyAction(true);
    try {
      await onUpsertEpisodeInfo(libraryEntry.animeKey, editingEp.number, {
        title: editEpTitle.trim(),
        duration: dur,
        airDate: editEpAirDate.trim() || null,
      });
      // If watch date was modified on a watched episode, update watchDate too
      if (editingEp.watched && editWatchDate !== (editingEp.watchDate ?? '')) {
        await onToggleEpisode(libraryEntry.animeKey, editingEp.number, dur, editWatchDate || null);
        await onToggleEpisode(libraryEntry.animeKey, editingEp.number, dur, editWatchDate || null);
      }
      setEditingEp(null);
    } finally {
      setBusyAction(false);
    }
  };

  const toggleSelectEp = (epNum: number) => {
    setSelectedEpisodes((prev) => {
      const next = new Set(prev);
      if (next.has(epNum)) next.delete(epNum);
      else next.add(epNum);
      return next;
    });
  };

  const handleApplyMultiSelect = async (markWatched: boolean) => {
    if (!libraryEntry || selectedEpisodes.size === 0) return;
    setBusyAction(true);
    try {
      const targets = mergedEpisodes
        .filter((e) => selectedEpisodes.has(e.number))
        .map((e) => ({ number: e.number, duration: e.duration }));
      await onSetMultipleEpisodes(libraryEntry.animeKey, targets, markWatched);
      setSelectedEpisodes(new Set());
      setMultiSelectMode(false);
    } finally {
      setBusyAction(false);
    }
  };

  const cutoffLabel =
    activeMeta.cutoffStatus === 'custom'
      ? 'Custom user entry'
      : activeMeta.cutoffStatus === 'added_after_cutoff'
      ? `Added after ${DATABASE_CUTOFF_DATE}`
      : `Available by ${DATABASE_CUTOFF_DATE}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 dark:bg-[#0a0d14] text-slate-900 dark:text-[#f4f6fa] overflow-y-auto">
      {/* Top Sticky Bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between gap-4 px-4 sm:px-6 h-14 bg-white/90 dark:bg-[#0a0d14]/90 backdrop-blur-md border-b border-slate-200 dark:border-white/10">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] inline-flex items-center gap-2 px-2 -ml-2 text-sm font-semibold hover:text-rose-500 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Back</span>
        </button>

        <span className="text-sm font-semibold truncate max-w-[50vw]">
          {activeMeta.title}
        </span>

        {!isCustom && externalId > 0 ? (
          <button
            type="button"
            onClick={() => void handleRefreshEpisodes()}
            disabled={refreshing}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-3 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing' : 'Refresh API'}</span>
          </button>
        ) : (
          <div className="w-16" />
        )}
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-20 space-y-8">
        {/* Hero Info Split */}
        <div className="flex flex-col md:flex-row gap-6 items-start">
          <div className="w-40 sm:w-48 mx-auto md:mx-0 shrink-0">
            <AnimePoster
              src={activeMeta.posterUrl}
              alt={activeMeta.title}
              progressPercent={libraryEntry ? progressPercent : undefined}
            />
          </div>

          <div className="flex-1 min-w-0 space-y-4 w-full">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>{activeMeta.format}</span>
                <span aria-hidden="true">·</span>
                <span>{activeMeta.releaseYear || 'Year TBA'}</span>
                <span aria-hidden="true">·</span>
                <span>{activeMeta.status}</span>
                <span aria-hidden="true">·</span>
                <span>{activeMeta.studio}</span>
                <span aria-hidden="true">·</span>
                <span>{cutoffLabel}</span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
                {activeMeta.title}
              </h1>

              {activeMeta.japaneseTitle && (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {activeMeta.japaneseTitle}
                </p>
              )}
            </div>

            {/* Key Specs Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-slate-200 dark:border-white/10">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Episodes</div>
                <div className="font-mono tabular-nums text-base font-bold mt-0.5">
                  {activeMeta.totalEpisodes || mergedEpisodes.length || 'TBA'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Avg Duration</div>
                <div className="font-mono tabular-nums text-base font-bold mt-0.5">
                  {activeMeta.avgDuration} min
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Seasons</div>
                <div className="font-mono tabular-nums text-base font-bold mt-0.5">
                  {activeMeta.totalSeasons}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Rating</div>
                <div className="font-mono tabular-nums text-base font-bold mt-0.5">
                  {activeMeta.rating > 0 ? `${activeMeta.rating}/100` : 'Unrated'}
                </div>
              </div>
            </div>

            {/* Genres as clean text */}
            {activeMeta.genres.length > 0 && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <span className="text-slate-500 dark:text-slate-400 mr-2">Genres:</span>
                {activeMeta.genres.join(' · ')}
              </p>
            )}

            {/* Personal Progress Banner if tracked */}
            {libraryEntry && (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold">
                    Your Progress: {libraryEntry.trackStatus}
                  </div>
                  <div className="font-mono tabular-nums text-sm font-bold text-rose-500">
                    {libraryEntry.watchedCount} /{' '}
                    {Math.max(activeMeta.totalEpisodes, mergedEpisodes.length) || '?'} eps ·{' '}
                    {formatWatchDuration(libraryEntry.watchedMinutes)}
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-rose-500 transition-[width] duration-200"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2.5 pt-1">
              {!libraryEntry ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      void onSignIn();
                    } else {
                      setShowAddForm((v) => !v);
                    }
                  }}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isAuthenticated ? 'Add to My List' : 'Sign In to Add to List'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleContinueWatching()}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {nextUnwatchedEp
                        ? `Continue Watching (Ep ${nextUnwatchedEp.number})`
                        : 'Log Next Episode'}
                    </span>
                  </button>

                  {libraryEntry.trackStatus !== 'Completed' && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleMarkAllCompleted()}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2.5 text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <CheckCheck className="w-4 h-4" />
                      <span>Mark as Completed</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowEditProgress((v) => !v)}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/15 px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Edit Progress</span>
                  </button>
                </>
              )}
            </div>

            {/* Add to List Inline Drawer */}
            {showAddForm && !libraryEntry && (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Tracking Status
                    </label>
                    <select
                      value={addStatus}
                      onChange={(e) => setAddStatus(e.target.value as TrackStatus)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm"
                    >
                      {TRACK_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Current Episode Watched
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(5000, activeMeta.totalEpisodes)}
                      value={addStartEpisode}
                      onChange={(e) =>
                        setAddStartEpisode(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleAddConfirm()}
                    className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                  >
                    {busyAction ? 'Adding...' : 'Confirm Add'}
                  </button>
                </div>
              </div>
            )}

            {/* Edit Progress Drawer */}
            {showEditProgress && libraryEntry && (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      List Status
                    </label>
                    <select
                      value={libraryEntry.trackStatus}
                      onChange={(e) =>
                        void onUpdateStatus(
                          libraryEntry.animeKey,
                          e.target.value as TrackStatus
                        )
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm"
                    >
                      {TRACK_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Set Current Episode (Marks 1..N)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={manualEpisodeInput}
                        onChange={(e) => setManualEpisodeInput(e.target.value)}
                        className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm font-mono tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          void onSetCurrentEpisode(
                            libraryEntry.animeKey,
                            Math.max(0, Number(manualEpisodeInput) || 0),
                            mergedEpisodes.map((e) => ({
                              number: e.number,
                              duration: e.duration,
                            })),
                            activeMeta.avgDuration
                          )
                        }
                        className="min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-white/10">
                  <button
                    type="button"
                    onClick={async () => {
                      await onRemoveFromLibrary(libraryEntry.animeKey);
                      setShowEditProgress(false);
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove from My List</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEditProgress(false)}
                    className="min-h-[40px] px-3 text-xs font-medium text-slate-500"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Synopsis */}
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Synopsis</h2>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line max-w-3xl">
            {activeMeta.synopsis || 'No synopsis available.'}
          </p>
        </section>

        {/* Individual Episode Tracker */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold">
                Episodes ({mergedEpisodes.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Historical cutoff: {DATABASE_CUTOFF_DATE}. Watch time sums each watched episode&apos;s actual duration.
              </p>
            </div>

            {libraryEntry && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMultiSelectMode((v) => !v);
                    setSelectedEpisodes(new Set());
                  }}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    multiSelectMode
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/5'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>{multiSelectMode ? 'Exit Multi-Select' : 'Select Multiple'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextNum =
                      mergedEpisodes.length > 0
                        ? Math.max(...mergedEpisodes.map((e) => e.number)) + 1
                        : 1;
                    setNewEpNumber(String(nextNum));
                    setNewEpDuration(String(activeMeta.avgDuration));
                    setShowAddEpisodeForm((v) => !v);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/15 px-3 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Missing Episode</span>
                </button>
              </div>
            )}
          </div>

          {detailError && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
              {detailError} — You can still manually add or edit episodes below.
            </div>
          )}

          {/* Multi-select action bar */}
          {libraryEntry && multiSelectMode && (
            <div className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-white dark:bg-[#151b28] px-4 py-2.5 shadow-sm">
              <span className="text-xs font-semibold font-mono tabular-nums">
                {selectedEpisodes.size} selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedEpisodes(new Set(pagedEpisodes.map((e) => e.number)))
                  }
                  className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  Select Page
                </button>
                <button
                  type="button"
                  disabled={selectedEpisodes.size === 0 || busyAction}
                  onClick={() => void handleApplyMultiSelect(true)}
                  className="min-h-[36px] px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold disabled:opacity-50"
                >
                  Mark Watched
                </button>
                <button
                  type="button"
                  disabled={selectedEpisodes.size === 0 || busyAction}
                  onClick={() => void handleApplyMultiSelect(false)}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-semibold disabled:opacity-50"
                >
                  Unmark
                </button>
              </div>
            </div>
          )}

          {/* Add Missing Episode Form */}
          {libraryEntry && showAddEpisodeForm && (
            <form
              onSubmit={(e) => void handleAddMissingEpisodeSubmit(e)}
              className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-4 space-y-3"
            >
              <div className="text-sm font-semibold">Add Missing Episode</div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Episode # *</label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    required
                    value={newEpNumber}
                    onChange={(e) => setNewEpNumber(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-500 mb-1">
                    Episode Title (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={newEpTitle}
                    onChange={(e) => setNewEpTitle(e.target.value)}
                    placeholder="Leave blank if unknown"
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Duration (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    required
                    value={newEpDuration}
                    onChange={(e) => setNewEpDuration(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Air Date (optional)
                  </label>
                  <input
                    type="date"
                    value={newEpAirDate}
                    onChange={(e) => setNewEpAirDate(e.target.value)}
                    className="min-h-[40px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddEpisodeForm(false)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                  >
                    Save Episode
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Edit Episode Form */}
          {libraryEntry && editingEp && (
            <form
              onSubmit={(e) => void handleSaveEditedEpisode(e)}
              className="rounded-2xl border border-rose-500/30 bg-white dark:bg-[#121722] p-4 space-y-3"
            >
              <div className="text-sm font-semibold">
                Update Episode {editingEp.number} Info
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-500 mb-1">Episode Title</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={editEpTitle}
                    onChange={(e) => setEditEpTitle(e.target.value)}
                    placeholder={`Episode ${editingEp.number}`}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Duration (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    required
                    value={editEpDuration}
                    onChange={(e) => setEditEpDuration(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Air Date</label>
                  <input
                    type="date"
                    value={editEpAirDate}
                    onChange={(e) => setEditEpAirDate(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm"
                  />
                </div>
                {editingEp.watched && (
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">
                      Personal Watch Date
                    </label>
                    <input
                      type="date"
                      value={editWatchDate}
                      onChange={(e) => setEditWatchDate(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm"
                    />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEp(null)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          )}

          {/* Episode Page Range Selector for Long Anime */}
          {totalEpPages > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: totalEpPages }, (_, i) => i + 1).map((pageNum) => {
                const startEp = (pageNum - 1) * EPISODES_PER_PAGE + 1;
                const endEp = Math.min(pageNum * EPISODES_PER_PAGE, mergedEpisodes.length);
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setEpPage(pageNum)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-mono tabular-nums font-semibold transition-colors ${
                      epPage === pageNum
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-200/70 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-white/10'
                    }`}
                  >
                    {startEp}–{endEp}
                  </button>
                );
              })}
            </div>
          )}

          {/* Episode List */}
          {loadingDetail && mergedEpisodes.length === 0 ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-16 rounded-xl bg-slate-200/60 dark:bg-white/5 animate-pulse"
                />
              ))}
            </div>
          ) : mergedEpisodes.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-6 text-center space-y-2">
              <p className="text-sm font-medium">
                {activeMeta.status === 'Upcoming'
                  ? 'Episodes have not aired yet.'
                  : 'No episode entries listed yet.'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ANITRACK never invents unavailable episode titles or release dates.
                {libraryEntry ? ' Use "Add Missing Episode" above to log episodes manually.' : ''}
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] divide-y divide-slate-200 dark:divide-white/10 overflow-hidden">
              {pagedEpisodes.map((ep) => {
                const isSelected = selectedEpisodes.has(ep.number);
                return (
                  <div
                    key={ep.number}
                    className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                      ep.watched ? 'bg-rose-500/[0.04]' : ''
                    }`}
                  >
                    {/* Multi-select or Watch Checkbox */}
                    {libraryEntry ? (
                      multiSelectMode ? (
                        <button
                          type="button"
                          onClick={() => toggleSelectEp(ep.number)}
                          aria-label={`Select episode ${ep.number}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-rose-500 shrink-0"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-5 h-5" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-400" />
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void onToggleEpisode(
                              libraryEntry.animeKey,
                              ep.number,
                              ep.duration,
                              new Date().toISOString().slice(0, 10)
                            )
                          }
                          aria-label={
                            ep.watched
                              ? `Unmark episode ${ep.number}`
                              : `Mark episode ${ep.number} watched`
                          }
                          className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-colors shrink-0 ${
                            ep.watched
                              ? 'bg-rose-600 border-rose-600 text-white'
                              : 'border-slate-300 dark:border-white/20 text-transparent hover:border-rose-500'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      )
                    ) : (
                      <div className="w-9 h-9 flex items-center justify-center rounded-lg bg-slate-100 dark:bg-white/5 font-mono tabular-nums text-xs font-semibold text-slate-500 shrink-0">
                        {ep.number}
                      </div>
                    )}

                    {/* Episode Title & Metadata */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                          Ep {String(ep.number).padStart(2, '0')}
                        </span>
                        <span className="text-sm font-medium truncate">
                          {ep.title ? ep.title : `Episode ${ep.number}`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="w-3 h-3" />
                          {ep.duration} min
                        </span>
                        {ep.airDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">Aired {ep.airDate}</span>
                          </>
                        )}
                        {ep.watched && ep.watchDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-rose-500 font-mono tabular-nums">
                              <Calendar className="w-3 h-3" />
                              Watched {ep.watchDate}
                            </span>
                          </>
                        )}
                        {ep.cutoffStatus === 'added_after_cutoff' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-500">Added after Dec 8, 2026</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Row Quick Actions */}
                    {libraryEntry && (
                      <div className="flex items-center gap-1 shrink-0">
                        {!ep.watched && ep.number > 1 && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              void onMarkAllPrevious(
                                libraryEntry.animeKey,
                                ep.number,
                                mergedEpisodes.map((e) => ({
                                  number: e.number,
                                  duration: e.duration,
                                }))
                              )
                            }
                            title={`Mark episodes 1 to ${ep.number} watched`}
                            className="hidden sm:inline-flex min-h-[36px] items-center px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap"
                          >
                            Mark 1–{ep.number}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEp(ep);
                            setEditEpTitle(ep.title ?? '');
                            setEditEpDuration(String(ep.duration));
                            setEditEpAirDate(ep.airDate ?? '');
                            setEditWatchDate(ep.watchDate ?? '');
                          }}
                          aria-label={`Edit episode ${ep.number}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
