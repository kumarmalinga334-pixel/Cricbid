import React, { useState } from 'react';
import { Plus, Trash2, Upload, X } from 'lucide-react';
import type { CustomAnimeInput } from '../hooks/useAnitrackStore';
import {
  ANIME_GENRES,
  TRACK_STATUSES,
  type AnimeFormat,
  type AnimeReleaseStatus,
  type TrackStatus,
} from '../types';
import {
  compressImageToDataUrl,
  CUSTOM_POSTER_DEFAULT,
} from '../utils/trackerEngine';

interface CustomAnimeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (input: CustomAnimeInput) => Promise<void>;
}

export const CustomAnimeModal: React.FC<CustomAnimeModalProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [japaneseTitle, setJapaneseTitle] = useState('');
  const [posterUrl, setPosterUrl] = useState(CUSTOM_POSTER_DEFAULT);
  const [releaseYear, setReleaseYear] = useState(2026);
  const [format, setFormat] = useState<AnimeFormat>('TV');
  const [status, setStatus] = useState<AnimeReleaseStatus>('Completed');
  const [studio, setStudio] = useState('');
  const [totalSeasons, setTotalSeasons] = useState(1);
  const [totalEpisodes, setTotalEpisodes] = useState(12);
  const [avgDuration, setAvgDuration] = useState(24);
  const [trackStatus, setTrackStatus] = useState<TrackStatus>('Watching');
  const [selectedGenres, setSelectedGenres] = useState<string[]>(['Action']);
  const [synopsis, setSynopsis] = useState('');
  const [episodes, setEpisodes] = useState<
    Array<{ number: number; title: string; duration: number; airDate: string | null }>
  >([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre)
        ? prev.filter((g) => g !== genre)
        : prev.length < 10
        ? [...prev, genre]
        : prev
    );
  };

  const handlePosterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageToDataUrl(file, 320, 440);
      setPosterUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process poster image.');
    }
  };

  const generateEpisodeRows = () => {
    const count = Math.min(200, Math.max(1, Math.round(totalEpisodes)));
    const nextRows = Array.from({ length: count }, (_, idx) => {
      const existing = episodes.find((ep) => ep.number === idx + 1);
      return (
        existing ?? {
          number: idx + 1,
          title: '',
          duration: avgDuration,
          airDate: null,
        }
      );
    });
    setEpisodes(nextRows);
  };

  const addSingleEpisodeRow = () => {
    const nextNum =
      episodes.length > 0 ? Math.max(...episodes.map((e) => e.number)) + 1 : 1;
    setEpisodes((prev) => [
      ...prev,
      { number: nextNum, title: '', duration: avgDuration, airDate: null },
    ]);
    if (nextNum > totalEpisodes) setTotalEpisodes(nextNum);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Please enter an anime name.');
      return;
    }

    setSaving(true);
    try {
      await onCreate({
        title: title.trim(),
        japaneseTitle: japaneseTitle.trim(),
        posterUrl: posterUrl.trim() || CUSTOM_POSTER_DEFAULT,
        releaseYear,
        genres: selectedGenres,
        synopsis: synopsis.trim(),
        format,
        status,
        studio: studio.trim() || 'Independent',
        totalSeasons,
        totalEpisodes: Math.max(totalEpisodes, episodes.length),
        avgDuration,
        trackStatus,
        episodes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add custom anime.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] text-slate-900 dark:text-[#f4f6fa] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/10">
          <h2 className="font-display text-lg font-bold">Add Custom Anime</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-4">
            <div className="w-28 shrink-0 space-y-2">
              <img
                src={posterUrl}
                alt="Custom poster preview"
                className="w-28 aspect-[3/4] rounded-xl object-cover border border-slate-200 dark:border-white/10"
              />
              <label className="w-full min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/15 px-2 py-1.5 text-xs font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-white/5">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePosterFile(e)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Anime Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter anime title"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Japanese Title
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={japaneseTitle}
                  onChange={(e) => setJapaneseTitle(e.target.value)}
                  placeholder="Optional native title"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Release Year
                </label>
                <input
                  type="number"
                  min={1950}
                  max={2100}
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(Number(e.target.value) || 2026)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3.5 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Studio
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={studio}
                  onChange={(e) => setStudio(e.target.value)}
                  placeholder="Studio name"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3.5 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Format
              </label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as AnimeFormat)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm"
              >
                <option value="TV">TV Series</option>
                <option value="MOVIE">Movie</option>
                <option value="OVA">OVA</option>
                <option value="ONA">ONA</option>
                <option value="SPECIAL">Special</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Air Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AnimeReleaseStatus)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm"
              >
                <option value="Completed">Completed</option>
                <option value="Airing">Airing</option>
                <option value="Upcoming">Upcoming</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Total Episodes
              </label>
              <input
                type="number"
                min={1}
                max={5000}
                value={totalEpisodes}
                onChange={(e) => setTotalEpisodes(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Ep Duration (min)
              </label>
              <input
                type="number"
                min={1}
                max={600}
                value={avgDuration}
                onChange={(e) => setAvgDuration(Math.max(1, Number(e.target.value) || 24))}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                My Tracking Status
              </label>
              <select
                value={trackStatus}
                onChange={(e) => setTrackStatus(e.target.value as TrackStatus)}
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
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Total Seasons
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={totalSeasons}
                onChange={(e) => setTotalSeasons(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Genres
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ANIME_GENRES.map((genre) => {
                const active = selectedGenres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => toggleGenre(genre)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Description / Synopsis
            </label>
            <textarea
              rows={3}
              maxLength={4000}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              placeholder="Write a brief synopsis..."
              className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] p-3 text-sm"
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Individual Episode List (Optional)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Leave empty to use default {totalEpisodes} episodes at {avgDuration}m each, or customize per episode.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={generateEpisodeRows}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  Generate {Math.min(200, totalEpisodes)} rows
                </button>
                <button
                  type="button"
                  onClick={addSingleEpisodeRow}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Ep
                </button>
              </div>
            </div>

            {episodes.length > 0 && (
              <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                {episodes.map((ep, idx) => (
                  <div key={ep.number} className="grid grid-cols-12 gap-2 items-center">
                    <span className="col-span-2 text-xs font-mono tabular-nums text-slate-500">
                      Ep {ep.number}
                    </span>
                    <input
                      type="text"
                      placeholder={`Episode ${ep.number} title`}
                      value={ep.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEpisodes((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, title: val } : row))
                        );
                      }}
                      className="col-span-6 min-h-[38px] rounded-lg border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-2.5 text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={ep.duration}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || avgDuration);
                        setEpisodes((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, duration: val } : row))
                        );
                      }}
                      className="col-span-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-2 text-xs font-mono tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEpisodes((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove episode"
                      className="col-span-1 min-h-[38px] flex items-center justify-center text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-medium hover:bg-slate-100 dark:hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Custom Anime'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
