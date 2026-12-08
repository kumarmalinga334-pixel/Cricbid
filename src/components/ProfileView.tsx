import React, { useEffect, useState } from 'react';
import { Check, Copy, LogOut, Moon, Plus, Sun, Upload } from 'lucide-react';
import type { ThemeMode, UserProfile, UserStats } from '../types';
import {
  AVATAR_PRESETS,
  compressImageToDataUrl,
  formatWatchDuration,
} from '../utils/trackerEngine';
import { PWAInstallButton } from './PWAInstallBanner';

interface ProfileViewProps {
  profile: UserProfile | null;
  isAuthenticated: boolean;
  stats: UserStats;
  theme: ThemeMode;
  authError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onToggleTheme: (next?: ThemeMode) => Promise<void>;
  onUpdateProfile: (patch: { username: string; avatarUrl: string }) => Promise<void>;
  onOpenCustomModal: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  isAuthenticated,
  stats,
  theme,
  authError,
  onSignIn,
  onSignOut,
  onToggleTheme,
  onUpdateProfile,
  onOpenCustomModal,
}) => {
  const [username, setUsername] = useState(profile?.username ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl ?? AVATAR_PRESETS[0]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (profile) {
      setUsername(profile.username);
      setAvatarUrl(profile.avatarUrl || AVATAR_PRESETS[0]);
    }
  }, [profile]);

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageToDataUrl(file, 220, 220);
      setAvatarUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      await onUpdateProfile({ username, avatarUrl });
      setSavedMsg('Profile saved and synced.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUid = () => {
    if (!profile?.uid) return;
    void navigator.clipboard?.writeText(profile.uid);
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Profile & Account</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage your account, appearance, and cross-device cloud sync.
        </p>
      </div>

      {/* Theme & Android Install Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold text-sm">Appearance Theme</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between dark and light mode across ANITRACK.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onToggleTheme()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/15 px-4 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2">
          <div className="text-sm font-semibold">Android & Mobile App</div>
          <PWAInstallButton variant="full" />
        </div>
      </section>

      {!isAuthenticated ? (
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-6 space-y-4">
          <h2 className="font-display text-lg font-bold">Sign In / Create Account</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Create your unique ANITRACK profile with Google Sign-In to save anime lists, individual episode watch dates, custom entries, and lifetime statistics across devices.
          </p>
          {authError && (
            <p className="text-xs text-rose-500">{authError}</p>
          )}
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="min-h-[46px] px-6 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 transition-colors"
          >
            Continue with Google
          </button>
        </section>
      ) : (
        <>
          {/* Account Summary */}
          <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-5 space-y-4">
            <div className="flex items-center gap-4">
              <img
                src={profile?.avatarUrl || AVATAR_PRESETS[0]}
                alt={profile?.username || 'User avatar'}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-white/15 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <h2 className="font-display text-lg font-bold truncate">
                  {profile?.username || 'Anime Fan'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {profile?.email}
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                    ID: {profile?.uid}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUid}
                    aria-label="Copy user ID"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-500 hover:underline"
                  >
                    {copiedId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedId ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-slate-200 dark:border-white/10 text-center">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Anime</div>
                <div className="font-mono tabular-nums text-base font-bold">
                  {stats.totalAnime}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Episodes</div>
                <div className="font-mono tabular-nums text-base font-bold">
                  {stats.totalWatchedEpisodes}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Watch Time</div>
                <div className="font-mono tabular-nums text-base font-bold">
                  {formatWatchDuration(stats.totalWatchMinutes)}
                </div>
              </div>
            </div>
          </section>

          {/* Edit Profile Form */}
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121722] p-5 space-y-4"
          >
            <h2 className="font-display text-base font-bold">Edit Profile</h2>

            {errorMsg && (
              <p className="text-xs text-rose-500">{errorMsg}</p>
            )}
            {savedMsg && (
              <p className="text-xs text-emerald-500 font-medium">{savedMsg}</p>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Username
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0d111a] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                Profile Picture
              </label>
              <div className="flex flex-wrap items-center gap-3">
                {AVATAR_PRESETS.map((preset, idx) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAvatarUrl(preset)}
                    className={`rounded-2xl overflow-hidden border-2 transition-transform ${
                      avatarUrl === preset
                        ? 'border-rose-500 scale-105'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={preset}
                      alt={`Avatar preset ${idx + 1}`}
                      className="w-14 h-14 object-cover"
                    />
                  </button>
                ))}

                <label className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/15 px-3.5 text-xs font-semibold cursor-pointer hover:bg-slate-100 dark:hover:bg-white/5">
                  <Upload className="w-4 h-4" />
                  <span>Upload Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleAvatarFile(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={onOpenCustomModal}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/15 px-3.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Custom Anime</span>
              </button>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/5 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </>
      )}
    </div>
  );
};
