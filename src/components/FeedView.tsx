import { Compass, Loader2, Play, RefreshCw, Sparkles } from 'lucide-react';
import type { MediaItem, MusicPlaybackSnapshot } from '../types';
import { DesktopMusicSplitPlayer } from './DesktopMusicSplitPlayer';
import { DesktopSplitPlayer } from './DesktopSplitPlayer';
import { MediaCard } from './MediaCard';
import { MusicTrackRow } from './MusicTrackRow';

interface FeedViewProps {
  appMode: 'videos' | 'music';
  isDesktop: boolean;
  isKidsTab?: boolean;
  activeTabName?: string;
  items: MediaItem[];
  seeds: string[];
  activeSeed: string | null;
  personalized: boolean;
  directionLabel?: string;
  clickedCountInBatch: number;
  loading: boolean;
  loadingBatch: boolean;
  error: string | null;
  playingItem: MediaItem | null;
  musicPlayback: MusicPlaybackSnapshot;
  shuffleQueue: boolean;
  loopQueue: boolean;
  startSeconds: number;
  hasPrev: boolean;
  hasNext: boolean;
  hasExpandedPlayer: boolean;
  isLiked: (id: string) => boolean;
  onSelectSeed: (seed: string | null) => void;
  onRefresh: () => void;
  onLoadNextBatch: () => void;
  onPlayItem: (item: MediaItem, queue: MediaItem[]) => void;
  onStopPlay: () => void;
  onToggleMusicPlayPause: () => void;
  onSeekMusicTo: (seconds: number) => void;
  onToggleMusicMute: () => void;
  onToggleShuffle: () => void;
  onToggleLoop: () => void;
  onPrev: () => void;
  onNext: () => void;
  onEnded: () => void;
  onExpandFull: (
    item: MediaItem,
    initialRotation: 0 | 90 | 180 | 270,
    startSeconds?: number,
    lockOnOpen?: boolean
  ) => void;
  onToggleLike: (item: MediaItem) => void;
  onOpenChannel: (channelQuery: string) => void;
}

export function FeedView({
  appMode,
  isDesktop,
  isKidsTab = false,
  activeTabName,
  items,
  seeds,
  activeSeed,
  personalized,
  directionLabel,
  clickedCountInBatch,
  loading,
  loadingBatch,
  error,
  playingItem,
  musicPlayback,
  shuffleQueue,
  loopQueue,
  startSeconds,
  hasPrev,
  hasNext,
  hasExpandedPlayer,
  isLiked,
  onSelectSeed,
  onRefresh,
  onLoadNextBatch,
  onPlayItem,
  onStopPlay,
  onToggleMusicPlayPause,
  onSeekMusicTo,
  onToggleMusicMute,
  onToggleShuffle,
  onToggleLoop,
  onPrev,
  onNext,
  onEnded,
  onExpandFull,
  onToggleLike,
  onOpenChannel,
}: FeedViewProps) {
  const splitVideoActive =
    isDesktop && appMode === 'videos' && Boolean(playingItem) && !hasExpandedPlayer;
  const splitMusicActive = isDesktop && appMode === 'music' && Boolean(playingItem);

  return (
    <main className="mx-auto max-w-[1440px] px-3 pb-36 pt-5 sm:px-6 sm:pt-6 lg:pb-24">
      <div className="flex flex-col gap-4 border-b border-[#E5E3DD] pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-[#27272F]">
        <div className="min-w-0 flex-1">
          <h1 className="font-display line-clamp-2 text-2xl font-bold tracking-tight text-[#111111] sm:text-3xl dark:text-[#F4F4F6]">
            {activeTabName && activeTabName !== 'Main'
              ? `${activeTabName} Feed`
              : 'For You Feed'}
          </h1>
          <p className="mt-1 text-sm text-[#5C5A55] dark:text-[#A1A1AA]">
            {isKidsTab
              ? 'Safe kids mix · Tap Rotate to lock screen touches'
              : directionLabel
                ? `${directionLabel} · ${items.length > 0 ? `${items.length} loaded` : '20 curated picks'}`
                : personalized
                  ? `${items.length > 0 ? `${items.length} loaded · ` : ''}Curated from what you watch, like, and search`
                  : '20 fresh picks · Watch or like videos to shape the next 30 below'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading || loadingBatch}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#E5E3DD] bg-white px-3.5 text-sm font-medium text-[#111111] transition-colors hover:border-[#E11D48] hover:text-[#E11D48] disabled:opacity-50 whitespace-nowrap dark:border-[#27272F] dark:bg-[#141418] dark:text-[#F4F4F6]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {items.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayItem(items[0], items)}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#E11D48] px-4 text-sm font-medium text-white transition-colors hover:bg-[#BE123C] whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Play All</span>
            </button>
          )}
        </div>
      </div>

      {seeds.length > 0 && (
        <div className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => onSelectSeed(null)}
            className={`min-h-[36px] cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeSeed === null
                ? 'bg-[#E11D48] text-white'
                : 'border border-[#E5E3DD] bg-white text-[#5C5A55] hover:border-[#E11D48] hover:text-[#111111] dark:border-[#27272F] dark:bg-[#141418] dark:text-[#A1A1AA] dark:hover:text-white'
            }`}
          >
            All Mix
          </button>
          {seeds.map((seed) => (
            <button
              key={seed}
              type="button"
              onClick={() => onSelectSeed(seed)}
              className={`max-w-[200px] min-h-[36px] cursor-pointer truncate rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeSeed === seed
                  ? 'bg-[#E11D48] text-white'
                  : 'border border-[#E5E3DD] bg-white text-[#5C5A55] hover:border-[#E11D48] hover:text-[#111111] dark:border-[#27272F] dark:bg-[#141418] dark:text-[#A1A1AA] dark:hover:text-white'
              }`}
            >
              {seed}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/5 px-4 py-3 text-sm text-[#BE123C] dark:text-[#FB7185]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="animate-pulse space-y-2.5">
              <div className="aspect-video w-full rounded-xl bg-[#EAE7E1] dark:bg-[#1E1E24]" />
              <div className="h-4 w-5/6 rounded bg-[#EAE7E1] dark:bg-[#1E1E24]" />
              <div className="h-3 w-1/2 rounded bg-[#EAE7E1] dark:bg-[#1E1E24]" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mx-auto mt-14 max-w-md rounded-2xl border border-[#E5E3DD] bg-white p-8 text-center dark:border-[#27272F] dark:bg-[#141418]">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF1F3] text-[#E11D48] dark:bg-[#27272F]">
            <Compass className="h-5 w-5" />
          </div>
          <h2 className="font-display text-lg font-semibold text-[#111111] dark:text-[#F4F4F6]">
            Nothing in your feed yet
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5C5A55] dark:text-[#A1A1AA]">
            Open any channel or watch videos and songs. Your personalized 20-pick feed will adapt
            to what you play.
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#E11D48] px-4 text-xs font-medium text-white hover:bg-[#BE123C]"
          >
            <span>Load 20 Picks</span>
          </button>
        </div>
      ) : (
        <>
          {splitMusicActive && playingItem ? (
            <div className="mt-6">
              <DesktopMusicSplitPlayer
                playingItem={playingItem}
                queue={items}
                queueTitle={
                  activeTabName && activeTabName !== 'Main'
                    ? `${activeTabName} Music Feed`
                    : 'For You Music Feed'
                }
                playback={musicPlayback}
                hasPrev={hasPrev}
                hasNext={hasNext}
                shuffleQueue={shuffleQueue}
                loopQueue={loopQueue}
                isLiked={isLiked}
                hasMore={true}
                loadingMore={loadingBatch}
                onLoadMore={onLoadNextBatch}
                onSelectTrack={(clicked) => onPlayItem(clicked, items)}
                onTogglePlayPause={onToggleMusicPlayPause}
                onSeekTo={onSeekMusicTo}
                onToggleMute={onToggleMusicMute}
                onPrev={onPrev}
                onNext={onNext}
                onToggleShuffle={onToggleShuffle}
                onToggleLoop={onToggleLoop}
                onToggleLike={onToggleLike}
                onOpenChannel={onOpenChannel}
                onClose={onStopPlay}
              />
            </div>
          ) : appMode === 'music' ? (
            <div className="mt-6 grid grid-cols-1 gap-2.5 lg:grid-cols-2">
              {items.map((item, idx) => (
                <MusicTrackRow
                  key={item.id}
                  item={item}
                  index={idx}
                  isPlaying={playingItem?.id === item.id}
                  isLiked={isLiked(item.id)}
                  onPlay={(clicked) => onPlayItem(clicked, items)}
                  onToggleLike={onToggleLike}
                  onOpenChannel={onOpenChannel}
                />
              ))}
            </div>
          ) : splitVideoActive && playingItem ? (
            <div className="mt-6">
              <DesktopSplitPlayer
                playingItem={playingItem}
                queue={items}
                queueTitle={
                  activeTabName && activeTabName !== 'Main'
                    ? `${activeTabName} Feed`
                    : 'For You Feed'
                }
                startSeconds={startSeconds}
                hasPrev={hasPrev}
                hasNext={hasNext}
                isKidsTab={isKidsTab}
                isLiked={isLiked}
                hasMore={true}
                loadingMore={loadingBatch}
                onLoadMore={onLoadNextBatch}
                onSelectVideo={(clicked) => onPlayItem(clicked, items)}
                onPrev={onPrev}
                onNext={onNext}
                onEnded={onEnded}
                onToggleLike={onToggleLike}
                onOpenFull={(sec) => onExpandFull(playingItem, 0, sec)}
                onLockKidsScreen={(sec) => onExpandFull(playingItem, 0, sec, true)}
                onClose={onStopPlay}
                onOpenChannel={onOpenChannel}
              />
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((item) => (
                <MediaCard
                  key={item.id}
                  item={item}
                  isPlaying={playingItem?.id === item.id}
                  suppressInlineFrame={hasExpandedPlayer || isDesktop}
                  isKidsTab={isKidsTab}
                  isLiked={isLiked(item.id)}
                  onPlay={(clicked) => onPlayItem(clicked, items)}
                  onStopPlay={onStopPlay}
                  onEnded={onEnded}
                  onExpandFull={onExpandFull}
                  onToggleLike={onToggleLike}
                  onOpenChannel={onOpenChannel}
                />
              ))}
            </div>
          )}

          {/* Smooth Inline Bottom Skeleton while appending 30 next items */}
          {loadingBatch && !splitVideoActive && !splitMusicActive && (
            <div
              aria-hidden="true"
              className={
                appMode === 'music'
                  ? 'mt-3 grid grid-cols-1 gap-2.5 lg:grid-cols-2'
                  : 'mt-7 grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              }
            >
              {Array.from({ length: 4 }).map((_, i) =>
                appMode === 'music' ? (
                  <div
                    key={i}
                    className="flex h-16 animate-pulse items-center gap-3 rounded-xl border border-[#E5E3DD] bg-white px-3 dark:border-[#27272F] dark:bg-[#141418]"
                  >
                    <div className="h-11 w-11 shrink-0 rounded-lg bg-[#EAE7E1] dark:bg-[#1E1E24]" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-3/4 rounded bg-[#EAE7E1] dark:bg-[#1E1E24]" />
                      <div className="h-3 w-1/3 rounded bg-[#EAE7E1] dark:bg-[#1E1E24]" />
                    </div>
                  </div>
                ) : (
                  <div key={i} className="animate-pulse space-y-2.5">
                    <div className="aspect-video w-full rounded-xl bg-[#EAE7E1] dark:bg-[#1E1E24]" />
                    <div className="h-4 w-5/6 rounded bg-[#EAE7E1] dark:bg-[#1E1E24]" />
                    <div className="h-3 w-1/2 rounded bg-[#EAE7E1] dark:bg-[#1E1E24]" />
                  </div>
                )
              )}
            </div>
          )}

          {/* Smooth Bottom Load Bar: Appends 30 fresh items below without removing above items */}
          <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#E5E3DD] bg-white p-4 sm:flex-row sm:items-center sm:p-5 dark:border-[#27272F] dark:bg-[#141418]">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#111111] dark:text-[#F4F4F6]">
                <Sparkles className="h-4 w-4 shrink-0 text-[#E11D48]" />
                <span>
                  {clickedCountInBatch === 0
                    ? `Load 30 fresh picks below (${items.length} showing)`
                    : `More like what you're watching (${clickedCountInBatch} played · ${items.length} showing)`}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#5C5A55] dark:text-[#A1A1AA]">
                {clickedCountInBatch === 0
                  ? 'Appends 30 new picks below while keeping everything above right here. Use Refresh at top for a brand-new set.'
                  : 'Appends 30 more unseen picks below matched to what you clicked and liked — no repeats.'}
              </p>
            </div>

            <button
              type="button"
              disabled={loadingBatch || loading}
              onClick={onLoadNextBatch}
              className="inline-flex h-11 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#BE123C] disabled:opacity-50 sm:h-10 sm:w-auto whitespace-nowrap"
            >
              {loadingBatch && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {loadingBatch
                  ? 'Loading 30 Picks...'
                  : clickedCountInBatch === 0
                    ? 'Load 30 New Picks'
                    : 'Load 30 More Like This'}
              </span>
            </button>
          </div>
        </>
      )}
    </main>
  );
}
