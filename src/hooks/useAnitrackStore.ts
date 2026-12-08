import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type {
  AnimeCatalogItem,
  AnimeEpisodeInfo,
  AnimeFormat,
  AnimeReleaseStatus,
  EpisodeOverrideRecord,
  LibraryAnimeEntry,
  ThemeMode,
  TrackStatus,
  UserProfile,
  UserStats,
  WatchedEpisodeRecord,
} from '../types';
import { fetchAnimeDetail } from '../utils/animeApiClient';
import {
  AVATAR_PRESETS,
  clampNumber,
  computeUserStats,
  computeWatchedTotals,
  CUSTOM_POSTER_DEFAULT,
  sanitizeOverridesForFirestore,
  sanitizeString,
} from '../utils/trackerEngine';

export interface CustomAnimeInput {
  title: string;
  japaneseTitle: string;
  posterUrl: string;
  releaseYear: number;
  genres: string[];
  synopsis: string;
  format: AnimeFormat;
  status: AnimeReleaseStatus;
  studio: string;
  totalSeasons: number;
  totalEpisodes: number;
  avgDuration: number;
  trackStatus: TrackStatus;
  episodes: Array<{ number: number; title: string; duration: number; airDate: string | null }>;
}

export function useAnitrackStore() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [library, setLibrary] = useState<LibraryAnimeEntry[]>([]);
  const [syncLoading, setSyncLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('anitrack_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  // Sync HTML .dark class whenever theme changes
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('anitrack_theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#0a0d14' : '#f7f8fc');
    }
  }, [theme]);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setLibrary([]);
        setSyncLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  // Subscribe to UserProfile and auto-create on first login
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || !user) return;
    setSyncLoading(true);
    const profilePath = `users/${uid}`;
    const profileRef = doc(db, 'users', uid);

    const unsubscribe = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          if (data.theme === 'dark' || data.theme === 'light') {
            setThemeState(data.theme);
          }
          setSyncLoading(false);
        } else {
          // Provision user profile document on first login
          const defaultUsername = sanitizeString(
            user.displayName || user.email?.split('@')[0] || 'Anime Fan',
            32,
            'Anime Fan'
          );
          const safeUsername =
            defaultUsername.length >= 2 ? defaultUsername : 'Anime Fan';
          const defaultAvatar =
            user.photoURL && user.photoURL.length <= 65000
              ? user.photoURL
              : AVATAR_PRESETS[0];
          const newProfile: UserProfile = {
            uid,
            username: safeUsername,
            email: sanitizeString(user.email || `${uid}@user.local`, 160),
            avatarUrl: defaultAvatar,
            theme,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          setDoc(profileRef, newProfile).catch((err) => {
            handleFirestoreError(err, OperationType.CREATE, profilePath);
          });
        }
      },
      (err) => {
        setSyncLoading(false);
        handleFirestoreError(err, OperationType.GET, profilePath);
      }
    );

    return unsubscribe;
  }, [authReady, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Subscribe to user's anime library (real-time cross-device sync)
  useEffect(() => {
    if (!authReady || !uid || !profile) return;
    const libPath = `users/${uid}/library`;
    const libQuery = query(
      collection(db, 'users', uid, 'library'),
      where('ownerId', '==', uid),
      limit(500)
    );

    const unsubscribe = onSnapshot(
      libQuery,
      (snapshot) => {
        const entries: LibraryAnimeEntry[] = snapshot.docs.map(
          (d) => d.data() as LibraryAnimeEntry
        );
        entries.sort((a, b) => (b.lastWatchedAt || b.addedAt) - (a.lastWatchedAt || a.addedAt));
        setLibrary(entries);
        setSyncLoading(false);
      },
      (err) => {
        setSyncLoading(false);
        handleFirestoreError(err, OperationType.LIST, libPath);
      }
    );

    return unsubscribe;
  }, [authReady, uid, Boolean(profile)]); // eslint-disable-line react-hooks/exhaustive-deps

  const libraryMap = useMemo(() => {
    const map = new Map<string, LibraryAnimeEntry>();
    for (const item of library) {
      map.set(item.animeKey, item);
    }
    return map;
  }, [library]);

  const stats: UserStats = useMemo(() => computeUserStats(library), [library]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setAuthError(msg);
      throw err;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const toggleTheme = useCallback(
    async (nextTheme?: ThemeMode) => {
      const target: ThemeMode = nextTheme ?? (theme === 'dark' ? 'light' : 'dark');
      setThemeState(target);
      if (uid && profile) {
        const profilePath = `users/${uid}`;
        try {
          await updateDoc(doc(db, 'users', uid), {
            theme: target,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, profilePath);
        }
      }
    },
    [theme, uid, profile]
  );

  const updateProfileInfo = useCallback(
    async (patch: { username: string; avatarUrl: string }) => {
      if (!uid) throw new Error('Sign in required.');
      const cleanName = sanitizeString(patch.username, 32);
      if (cleanName.length < 2) {
        throw new Error('Username must be at least 2 characters.');
      }
      const cleanAvatar = sanitizeString(patch.avatarUrl, 65000);
      const profilePath = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          username: cleanName,
          avatarUrl: cleanAvatar,
          theme,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, profilePath);
      }
    },
    [uid, theme]
  );

  const addAnimeToLibrary = useCallback(
    async (
      item: AnimeCatalogItem,
      trackStatus: TrackStatus,
      initialWatchedEpisode = 0,
      knownEpisodes?: AnimeEpisodeInfo[]
    ) => {
      if (!uid) throw new Error('Please sign in to save anime to your library.');
      const animeKey = item.animeKey.replace(/[^a-zA-Z0-9_\-]/g, '');
      const docPath = `users/${uid}/library/${animeKey}`;

      const watchedEpisodes: Record<string, WatchedEpisodeRecord> = {};
      const today = new Date().toISOString().slice(0, 10);
      const targetEp = clampNumber(initialWatchedEpisode, 0, 5000);
      const epLookup = new Map<number, AnimeEpisodeInfo>();
      for (const ep of knownEpisodes ?? []) {
        epLookup.set(ep.number, ep);
      }

      for (let i = 1; i <= targetEp; i++) {
        const dur = clampNumber(epLookup.get(i)?.duration ?? item.avgDuration, 1, 600);
        watchedEpisodes[String(i)] = { d: dur, w: today };
      }

      const { watchedCount, watchedMinutes } = computeWatchedTotals(watchedEpisodes);
      const nowMs = Date.now();

      const payload: LibraryAnimeEntry = {
        animeKey,
        ownerId: uid,
        source: item.source,
        externalId: item.externalId,
        title: sanitizeString(item.title, 200, 'Untitled Anime'),
        japaneseTitle: sanitizeString(item.japaneseTitle, 200),
        posterUrl: sanitizeString(item.posterUrl, 65000),
        releaseYear: clampNumber(item.releaseYear || 0, 0, 2100),
        genres: (item.genres ?? []).slice(0, 15).map((g) => sanitizeString(g, 40)),
        synopsis: sanitizeString(item.synopsis, 4000),
        format: item.format,
        status: item.status,
        studio: sanitizeString(item.studio, 120),
        rating: clampNumber(item.rating || 0, 0, 100),
        totalSeasons: clampNumber(item.totalSeasons || 1, 1, 100),
        totalEpisodes: clampNumber(item.totalEpisodes || 0, 0, 5000),
        avgDuration: clampNumber(item.avgDuration || 24, 1, 600),
        trackStatus,
        isCustom: item.source === 'custom',
        cutoffStatus: item.cutoffStatus,
        lastRefreshedAt: new Date().toISOString(),
        watchedEpisodes,
        episodeOverrides: {},
        watchedCount,
        watchedMinutes,
        lastWatchedAt: watchedCount > 0 ? nowMs : 0,
        addedAt: nowMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'users', uid, 'library', animeKey), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      }
    },
    [uid]
  );

  const removeAnimeFromLibrary = useCallback(
    async (animeKey: string) => {
      if (!uid) return;
      const docPath = `users/${uid}/library/${animeKey}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'library', animeKey));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    },
    [uid]
  );

  const updateTrackStatus = useCallback(
    async (animeKey: string, trackStatus: TrackStatus) => {
      if (!uid) throw new Error('Sign in required.');
      const entry = libraryMap.get(animeKey);
      if (!entry) return;
      const docPath = `users/${uid}/library/${animeKey}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'library', animeKey), {
          trackStatus,
          watchedEpisodes: entry.watchedEpisodes,
          watchedCount: entry.watchedCount,
          watchedMinutes: entry.watchedMinutes,
          lastWatchedAt: entry.lastWatchedAt,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
    },
    [uid, libraryMap]
  );

  const saveEpisodeProgress = useCallback(
    async (
      animeKey: string,
      nextWatchedEpisodes: Record<string, WatchedEpisodeRecord>,
      nextTrackStatus?: TrackStatus
    ) => {
      if (!uid) throw new Error('Sign in required.');
      const entry = libraryMap.get(animeKey);
      if (!entry) return;

      const { watchedCount, watchedMinutes } = computeWatchedTotals(nextWatchedEpisodes);
      let resolvedStatus = nextTrackStatus ?? entry.trackStatus;

      if (!nextTrackStatus) {
        if (
          entry.totalEpisodes > 0 &&
          watchedCount >= entry.totalEpisodes &&
          entry.status === 'Completed'
        ) {
          resolvedStatus = 'Completed';
        } else if (watchedCount > 0 && entry.trackStatus === 'Plan to Watch') {
          resolvedStatus = 'Watching';
        }
      }

      const docPath = `users/${uid}/library/${animeKey}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'library', animeKey), {
          trackStatus: resolvedStatus,
          watchedEpisodes: nextWatchedEpisodes,
          watchedCount,
          watchedMinutes,
          lastWatchedAt: watchedCount > entry.watchedCount ? Date.now() : entry.lastWatchedAt,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
    },
    [uid, libraryMap]
  );

  const toggleEpisodeWatched = useCallback(
    async (
      animeKey: string,
      episodeNumber: number,
      durationMinutes: number,
      watchDate: string | null = new Date().toISOString().slice(0, 10)
    ) => {
      const entry = libraryMap.get(animeKey);
      if (!entry) return;
      const key = String(episodeNumber);
      const next = { ...entry.watchedEpisodes };
      if (next[key]) {
        delete next[key];
      } else {
        next[key] = {
          d: clampNumber(durationMinutes, 1, 600),
          w: watchDate,
        };
      }
      await saveEpisodeProgress(animeKey, next);
    },
    [libraryMap, saveEpisodeProgress]
  );

  const setMultipleEpisodesWatched = useCallback(
    async (
      animeKey: string,
      episodes: Array<{ number: number; duration: number }>,
      watched: boolean,
      watchDate: string | null = new Date().toISOString().slice(0, 10)
    ) => {
      const entry = libraryMap.get(animeKey);
      if (!entry) return;
      const next = { ...entry.watchedEpisodes };
      for (const ep of episodes) {
        const key = String(ep.number);
        if (watched) {
          // Never double count or overwrite existing watchDate if already watched
          if (!next[key]) {
            next[key] = {
              d: clampNumber(ep.duration, 1, 600),
              w: watchDate,
            };
          }
        } else {
          delete next[key];
        }
      }
      await saveEpisodeProgress(animeKey, next);
    },
    [libraryMap, saveEpisodeProgress]
  );

  const markAllPreviousWatched = useCallback(
    async (
      animeKey: string,
      upToEpisode: number,
      episodes: Array<{ number: number; duration: number }>,
      watchDate: string | null = new Date().toISOString().slice(0, 10)
    ) => {
      const targets = episodes.filter((ep) => ep.number <= upToEpisode);
      await setMultipleEpisodesWatched(animeKey, targets, true, watchDate);
    },
    [setMultipleEpisodesWatched]
  );

  const setCurrentEpisodeCount = useCallback(
    async (
      animeKey: string,
      targetEpisode: number,
      episodes: Array<{ number: number; duration: number }>,
      avgDuration: number
    ) => {
      const entry = libraryMap.get(animeKey);
      if (!entry) return;
      const clamped = clampNumber(targetEpisode, 0, 5000);
      const next: Record<string, WatchedEpisodeRecord> = {};
      const today = new Date().toISOString().slice(0, 10);
      const epDurMap = new Map<number, number>();
      for (const ep of episodes) epDurMap.set(ep.number, ep.duration);

      for (let i = 1; i <= clamped; i++) {
        const key = String(i);
        const existingRec = entry.watchedEpisodes[key];
        next[key] = existingRec ?? {
          d: clampNumber(epDurMap.get(i) ?? avgDuration, 1, 600),
          w: today,
        };
      }
      await saveEpisodeProgress(animeKey, next);
    },
    [libraryMap, saveEpisodeProgress]
  );

  const markAnimeCompleted = useCallback(
    async (
      animeKey: string,
      episodes: Array<{ number: number; duration: number }>
    ) => {
      const entry = libraryMap.get(animeKey);
      if (!entry) return;
      const next = { ...entry.watchedEpisodes };
      const today = new Date().toISOString().slice(0, 10);
      for (const ep of episodes) {
        const key = String(ep.number);
        if (!next[key]) {
          next[key] = {
            d: clampNumber(ep.duration, 1, 600),
            w: today,
          };
        }
      }
      await saveEpisodeProgress(animeKey, next, 'Completed');
    },
    [libraryMap, saveEpisodeProgress]
  );

  const upsertEpisodeInfo = useCallback(
    async (
      animeKey: string,
      episodeNumber: number,
      patch: {
        title?: string;
        duration?: number;
        airDate?: string | null;
        isCustom?: boolean;
      }
    ) => {
      if (!uid) throw new Error('Sign in required.');
      const entry = libraryMap.get(animeKey);
      if (!entry) return;

      const key = String(clampNumber(episodeNumber, 1, 5000));
      const nextOverrides = sanitizeOverridesForFirestore({
        ...entry.episodeOverrides,
        [key]: {
          ...entry.episodeOverrides[key],
          ...patch,
        },
      });

      // Keep watchedEpisodes duration synchronized if this episode is already watched
      const nextWatched = { ...entry.watchedEpisodes };
      if (nextWatched[key] && patch.duration !== undefined) {
        nextWatched[key] = {
          ...nextWatched[key],
          d: clampNumber(patch.duration, 1, 600),
        };
      }

      const maxEp = Math.max(entry.totalEpisodes, Number(key));
      const { watchedCount, watchedMinutes } = computeWatchedTotals(nextWatched);
      const docPath = `users/${uid}/library/${animeKey}`;

      try {
        await updateDoc(doc(db, 'users', uid, 'library', animeKey), {
          totalEpisodes: maxEp,
          episodeOverrides: nextOverrides,
          watchedEpisodes: nextWatched,
          watchedCount,
          watchedMinutes,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
    },
    [uid, libraryMap]
  );

  const refreshLibraryAnimeFromApi = useCallback(
    async (animeKey: string) => {
      if (!uid) throw new Error('Sign in required.');
      const entry = libraryMap.get(animeKey);
      if (!entry || entry.isCustom || entry.externalId <= 0) return null;

      const detail = await fetchAnimeDetail(entry.externalId, true);
      const docPath = `users/${uid}/library/${animeKey}`;

      // Keep existing watchedEpisodes and episodeOverrides intact!
      try {
        await updateDoc(doc(db, 'users', uid, 'library', animeKey), {
          title: sanitizeString(detail.title, 200, entry.title),
          japaneseTitle: sanitizeString(detail.japaneseTitle, 200),
          posterUrl: sanitizeString(detail.posterUrl, 65000, entry.posterUrl),
          releaseYear: clampNumber(detail.releaseYear || entry.releaseYear, 0, 2100),
          genres: detail.genres.slice(0, 15),
          synopsis: sanitizeString(detail.synopsis, 4000, entry.synopsis),
          format: detail.format,
          status: detail.status,
          studio: sanitizeString(detail.studio, 120, entry.studio),
          rating: clampNumber(detail.rating || 0, 0, 100),
          totalSeasons: clampNumber(detail.totalSeasons || 1, 1, 100),
          totalEpisodes: Math.max(
            clampNumber(detail.totalEpisodes || 0, 0, 5000),
            entry.totalEpisodes
          ),
          avgDuration: clampNumber(detail.avgDuration || entry.avgDuration, 1, 600),
          cutoffStatus: detail.cutoffStatus,
          lastRefreshedAt: detail.lastRefreshedAt,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }

      return detail;
    },
    [uid, libraryMap]
  );

  const createCustomAnime = useCallback(
    async (input: CustomAnimeInput) => {
      if (!uid) throw new Error('Please sign in to save custom anime.');
      const animeKey = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const docPath = `users/${uid}/library/${animeKey}`;

      const overrides: Record<string, EpisodeOverrideRecord> = {};
      for (const ep of input.episodes) {
        const epNum = clampNumber(ep.number, 1, 5000);
        overrides[String(epNum)] = {
          title: sanitizeString(ep.title, 160),
          duration: clampNumber(ep.duration || input.avgDuration, 1, 600),
          airDate: ep.airDate ? ep.airDate.slice(0, 20) : null,
          isCustom: true,
          cutoffStatus: 'custom',
        };
      }

      const nowMs = Date.now();
      const totalEps = Math.max(
        clampNumber(input.totalEpisodes, 1, 5000),
        input.episodes.length
      );

      const payload: LibraryAnimeEntry = {
        animeKey,
        ownerId: uid,
        source: 'custom',
        externalId: 0,
        title: sanitizeString(input.title, 200, 'Custom Anime'),
        japaneseTitle: sanitizeString(input.japaneseTitle, 200),
        posterUrl: sanitizeString(input.posterUrl || CUSTOM_POSTER_DEFAULT, 65000),
        releaseYear: clampNumber(input.releaseYear || 2026, 0, 2100),
        genres: input.genres.slice(0, 15).map((g) => sanitizeString(g, 40)),
        synopsis: sanitizeString(input.synopsis, 4000),
        format: input.format,
        status: input.status,
        studio: sanitizeString(input.studio || 'Independent', 120),
        rating: 0,
        totalSeasons: clampNumber(input.totalSeasons || 1, 1, 100),
        totalEpisodes: totalEps,
        avgDuration: clampNumber(input.avgDuration || 24, 1, 600),
        trackStatus: input.trackStatus,
        isCustom: true,
        cutoffStatus: 'custom',
        lastRefreshedAt: new Date().toISOString(),
        watchedEpisodes: {},
        episodeOverrides: sanitizeOverridesForFirestore(overrides),
        watchedCount: 0,
        watchedMinutes: 0,
        lastWatchedAt: 0,
        addedAt: nowMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'users', uid, 'library', animeKey), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      }

      return payload;
    },
    [uid]
  );

  return {
    authReady,
    user,
    profile,
    library,
    libraryMap,
    stats,
    syncLoading,
    authError,
    theme,
    signInWithGoogle,
    signOutUser,
    toggleTheme,
    updateProfileInfo,
    addAnimeToLibrary,
    removeAnimeFromLibrary,
    updateTrackStatus,
    toggleEpisodeWatched,
    setMultipleEpisodesWatched,
    markAllPreviousWatched,
    setCurrentEpisodeCount,
    markAnimeCompleted,
    upsertEpisodeInfo,
    refreshLibraryAnimeFromApi,
    createCustomAnime,
  };
}
