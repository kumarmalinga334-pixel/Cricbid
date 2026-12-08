import React, { useState } from 'react';
import {
  BarChart3,
  BookmarkCheck,
  Compass,
  Home,
  Moon,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { AnimeDetailModal } from './components/AnimeDetailModal';
import { CustomAnimeModal } from './components/CustomAnimeModal';
import { DiscoverView } from './components/DiscoverView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { MyAnimeView } from './components/MyAnimeView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallBanner';
import { ProfileView } from './components/ProfileView';
import { StatisticsView } from './components/StatisticsView';
import { useAnitrackStore } from './hooks/useAnitrackStore';
import type { AnimeCatalogItem, LibraryAnimeEntry, NavTab } from './types';
import { AVATAR_PRESETS } from './utils/trackerEngine';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'library', label: 'My Anime', icon: BookmarkCheck },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'stats', label: 'Statistics', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: UserIcon },
];

function AnitrackAppContent() {
  const store = useAnitrackStore();
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [discoverInitialSearch, setDiscoverInitialSearch] = useState('');
  const [selectedAnime, setSelectedAnime] = useState<
    AnimeCatalogItem | LibraryAnimeEntry | null
  >(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);

  const isAuthenticated = Boolean(store.user);

  const handleSearchJump = (query: string) => {
    setDiscoverInitialSearch(query);
    setActiveTab('discover');
  };

  const handleQuickIncrementEpisode = async (entry: LibraryAnimeEntry) => {
    const nextEp = entry.watchedCount + 1;
    await store.toggleEpisodeWatched(
      entry.animeKey,
      nextEp,
      entry.avgDuration || 24,
      new Date().toISOString().slice(0, 10)
    );
  };

  const handleSelectAnimeKey = (animeKey: string) => {
    const found = store.libraryMap.get(animeKey);
    if (found) setSelectedAnime(found);
  };

  const selectedLibraryEntry = selectedAnime
    ? store.libraryMap.get(selectedAnime.animeKey) ?? null
    : null;

  return (
    <div className="min-h-screen bg-[#f7f8fc] dark:bg-[#0a0d14] text-slate-900 dark:text-[#f4f6fa] transition-colors duration-200">
      <OfflineIndicator />

      {/* Top Navigation Bar (Strict 3-Zone Contract on Desktop, Compact 48px on Mobile) */}
      <header className="sticky top-0 z-30 h-12 lg:h-16 bg-white/90 dark:bg-[#0a0d14]/90 backdrop-blur-md border-b border-slate-200 dark:border-white/10">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0"
          >
            ANITRACK
          </button>

          {/* Zone 2: 5 Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'text-slate-900 dark:text-white border-rose-600 font-semibold'
                      : 'border-transparent hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton variant="compact" />
            </div>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                aria-label="Open profile"
                className="flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-slate-100 dark:hover:bg-white/5 whitespace-nowrap shrink-0"
              >
                <img
                  src={store.profile?.avatarUrl || AVATAR_PRESETS[0]}
                  alt={store.profile?.username || 'Profile'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-lg object-cover border border-slate-200 dark:border-white/15"
                />
                <span className="hidden sm:inline text-xs font-semibold max-w-[120px] truncate">
                  {store.profile?.username || 'Profile'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void store.signInWithGoogle()}
                className="min-h-[36px] lg:min-h-[40px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => void store.toggleTheme()}
              aria-label="Toggle dark or light theme"
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
            >
              {store.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-12">
        {activeTab === 'home' && (
          <HomeView
            profile={store.profile}
            isAuthenticated={isAuthenticated}
            library={store.library}
            stats={store.stats}
            onSignIn={store.signInWithGoogle}
            onNavigate={setActiveTab}
            onSearchJump={handleSearchJump}
            onSelectAnime={setSelectedAnime}
            onQuickIncrementEpisode={handleQuickIncrementEpisode}
          />
        )}

        {activeTab === 'library' && (
          <MyAnimeView
            isAuthenticated={isAuthenticated}
            library={store.library}
            onSignIn={store.signInWithGoogle}
            onSelectAnime={setSelectedAnime}
            onUpdateStatus={store.updateTrackStatus}
            onOpenCustomModal={() => {
              if (!isAuthenticated) void store.signInWithGoogle();
              else setCustomModalOpen(true);
            }}
            onGoDiscover={() => setActiveTab('discover')}
          />
        )}

        {activeTab === 'discover' && (
          <DiscoverView
            initialSearch={discoverInitialSearch}
            libraryMap={store.libraryMap}
            isAuthenticated={isAuthenticated}
            onSignIn={store.signInWithGoogle}
            onSelectAnime={setSelectedAnime}
            onQuickAdd={(item, status) => store.addAnimeToLibrary(item, status, 0)}
            onOpenCustomModal={() => {
              if (!isAuthenticated) void store.signInWithGoogle();
              else setCustomModalOpen(true);
            }}
          />
        )}

        {activeTab === 'stats' && (
          <StatisticsView
            stats={store.stats}
            library={store.library}
            isAuthenticated={isAuthenticated}
            onSignIn={store.signInWithGoogle}
            onSelectAnimeKey={handleSelectAnimeKey}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={store.profile}
            isAuthenticated={isAuthenticated}
            stats={store.stats}
            theme={store.theme}
            authError={store.authError}
            onSignIn={store.signInWithGoogle}
            onSignOut={store.signOutUser}
            onToggleTheme={store.toggleTheme}
            onUpdateProfile={store.updateProfileInfo}
            onOpenCustomModal={() => setCustomModalOpen(true)}
          />
        )}
      </main>

      {/* Mobile / Android Bottom Navigation Bar (5 Tabs) */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/95 dark:bg-[#0a0d14]/95 backdrop-blur-md border-t border-slate-200 dark:border-white/10"
      >
        <div className="grid grid-cols-5 h-full items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-rose-600 dark:text-rose-500'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Anime Profile & Individual Episode Tracker */}
      {selectedAnime && (
        <AnimeDetailModal
          anime={selectedAnime}
          libraryEntry={selectedLibraryEntry}
          isAuthenticated={isAuthenticated}
          onSignIn={store.signInWithGoogle}
          onClose={() => setSelectedAnime(null)}
          onAddToLibrary={store.addAnimeToLibrary}
          onRemoveFromLibrary={store.removeAnimeFromLibrary}
          onUpdateStatus={store.updateTrackStatus}
          onToggleEpisode={store.toggleEpisodeWatched}
          onSetMultipleEpisodes={store.setMultipleEpisodesWatched}
          onMarkAllPrevious={store.markAllPreviousWatched}
          onSetCurrentEpisode={store.setCurrentEpisodeCount}
          onMarkCompleted={store.markAnimeCompleted}
          onUpsertEpisodeInfo={store.upsertEpisodeInfo}
          onRefreshFromApi={store.refreshLibraryAnimeFromApi}
        />
      )}

      {/* Custom Anime Modal */}
      <CustomAnimeModal
        isOpen={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        onCreate={async (input) => {
          const created = await store.createCustomAnime(input);
          setSelectedAnime(created);
        }}
      />
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <AnitrackAppContent />
    </ErrorBoundary>
  );
}

export default App;
