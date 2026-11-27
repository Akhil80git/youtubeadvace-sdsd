import {
  Disc3,
  Heart,
  Loader2,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { MediaItem, MusicPlaybackSnapshot } from '../types';

interface DesktopMusicSplitPlayerProps {
  playingItem: MediaItem;
  queue: MediaItem[];
  queueTitle: string;
  playback: MusicPlaybackSnapshot;
  hasPrev: boolean;
  hasNext: boolean;
  shuffleQueue: boolean;
  loopQueue: boolean;
  isLiked: (id: string) => boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  onSelectTrack: (item: MediaItem) => void;
  onTogglePlayPause: () => void;
  onSeekTo: (seconds: number) => void;
  onToggleMute: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onToggleLoop: () => void;
  onToggleLike: (item: MediaItem) => void;
  onOpenChannel?: (channelQuery: string) => void;
  onClose: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function DesktopMusicSplitPlayer({
  playingItem,
  queue,
  queueTitle,
  playback,
  hasPrev,
  hasNext,
  shuffleQueue,
  loopQueue,
  isLiked,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onSelectTrack,
  onTogglePlayPause,
  onSeekTo,
  onToggleMute,
  onPrev,
  onNext,
  onToggleShuffle,
  onToggleLoop,
  onToggleLike,
  onOpenChannel,
  onClose,
}: DesktopMusicSplitPlayerProps) {
  const queueListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = queueListRef.current;
    if (!container || !playingItem.id) return;
    const rafId = requestAnimationFrame(() => {
      const row = container.querySelector<HTMLElement>(
        `[data-queue-id="${CSS.escape(playingItem.id)}"]`
      );
      if (!row) return;
      const targetTop =
        row.offsetTop - container.offsetTop - container.clientHeight / 2 + row.clientHeight / 2;
      container.scrollTop = Math.max(0, targetTop);
    });
    return () => cancelAnimationFrame(rafId);
  }, [playingItem.id]);
  const likedActive = isLiked(playingItem.id);
  const currentIndex = queue.findIndex((q) => q.id === playingItem.id);
  const progressPct =
    playback.duration > 0
      ? Math.min(100, (playback.currentTime / playback.duration) * 100)
      : 0;

  const channelTarget = playingItem.channelPath || playingItem.channelTitle || '';

  function handleProgressClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!playback.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeekTo(ratio * playback.duration);
  }

  return (
    <section
      aria-label="Desktop music studio player"
      className="hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-6"
    >
      {/* Left Sticky Now-Playing Stage */}
      <div className="lg:sticky lg:top-16 lg:col-span-5">
        <div className="overflow-hidden rounded-2xl border border-[#E5E3DD] bg-white p-6 shadow-sm dark:border-[#27272F] dark:bg-[#141418]">
          {/* Artwork Showcase */}
          <div className="relative mx-auto aspect-square max-w-[340px] overflow-hidden rounded-2xl bg-[#F2F0EC] shadow-md ring-1 ring-black/5 dark:bg-[#1E1E24] dark:ring-white/10">
            {playingItem.thumbnail ? (
              <img
                src={playingItem.thumbnail}
                alt={playingItem.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#FFF1F3] text-[#E11D48] dark:bg-[#1E1E24]">
                <Disc3 className="h-16 w-16" />
              </div>
            )}
          </div>

          {/* Track Title + Clickable Artist/Channel */}
          <div className="mt-5 flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-display line-clamp-2 text-xl font-bold leading-snug text-[#111111] [text-wrap:balance] dark:text-[#F4F4F6]">
                {playingItem.title}
              </h2>

              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[#5C5A55] dark:text-[#A1A1AA]">
                {playingItem.channelTitle && channelTarget && onOpenChannel ? (
                  <button
                    type="button"
                    onClick={() => onOpenChannel(channelTarget)}
                    className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#111111] transition-colors hover:text-[#E11D48] hover:underline dark:text-[#F4F4F6]"
                  >
                    <span>{playingItem.channelTitle}</span>
                    <UserPlus className="h-3.5 w-3.5 text-[#E11D48]" />
                  </button>
                ) : playingItem.channelTitle ? (
                  <span className="font-medium">{playingItem.channelTitle}</span>
                ) : null}

                {playingItem.channelTitle && playingItem.viewsText && (
                  <span aria-hidden="true">·</span>
                )}
                {playingItem.viewsText && (
                  <span className="text-xs tabular-nums">{playingItem.viewsText}</span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onToggleLike(playingItem)}
              aria-label={likedActive ? 'Unlike track' : 'Like track'}
              aria-pressed={likedActive}
              className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                likedActive
                  ? 'border-[#E11D48] bg-[#E11D48] text-white'
                  : 'border-[#E5E3DD] bg-[#FAF9F7] text-[#5C5A55] hover:border-[#E11D48] hover:text-[#E11D48] dark:border-[#27272F] dark:bg-[#1E1E24] dark:text-[#A1A1AA]'
              }`}
            >
              <Heart className={`h-4 w-4 ${likedActive ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Interactive Scrubber */}
          <div className="mt-5">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Seek track position"
              aria-valuemin={0}
              aria-valuemax={Math.round(playback.duration)}
              aria-valuenow={Math.round(playback.currentTime)}
              onClick={handleProgressClick}
              className="group relative h-2 w-full cursor-pointer overflow-hidden rounded-full bg-[#EAE7E1] dark:bg-[#27272F]"
            >
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full rounded-full bg-[#E11D48] transition-[width] duration-200"
              />
            </div>

            <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-[#73716C] dark:text-[#A1A1AA]">
              <span>{formatTime(playback.currentTime)}</span>
              <span>{playback.duration > 0 ? formatTime(playback.duration) : playingItem.duration || '0:00'}</span>
            </div>
          </div>

          {/* Primary Transport Controls */}
          <div className="mt-4 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={shuffleQueue}
              className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl transition-colors ${
                shuffleQueue
                  ? 'bg-[#FFF1F3] text-[#E11D48] dark:bg-[#E11D48]/20'
                  : 'text-[#5C5A55] hover:bg-[#FAF9F7] hover:text-[#111111] dark:text-[#A1A1AA] dark:hover:bg-[#1E1E24] dark:hover:text-white'
              }`}
            >
              <Shuffle className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!hasPrev}
                onClick={onPrev}
                aria-label="Previous track"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#E5E3DD] bg-[#FAF9F7] text-[#111111] transition-colors hover:border-[#E11D48] hover:text-[#E11D48] disabled:cursor-not-allowed disabled:opacity-35 dark:border-[#27272F] dark:bg-[#1E1E24] dark:text-[#F4F4F6]"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={onTogglePlayPause}
                aria-label={playback.isPlaying ? 'Pause track' : 'Play track'}
                className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-[#E11D48] text-white shadow-md shadow-[#E11D48]/20 transition-transform hover:scale-105 hover:bg-[#BE123C]"
              >
                {playback.isPlaying ? (
                  <Pause className="h-5 w-5 fill-current" />
                ) : (
                  <Play className="h-5 w-5 translate-x-0.5 fill-current" />
                )}
              </button>

              <button
                type="button"
                disabled={!hasNext}
                onClick={onNext}
                aria-label="Next track"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#E5E3DD] bg-[#FAF9F7] text-[#111111] transition-colors hover:border-[#E11D48] hover:text-[#E11D48] disabled:cursor-not-allowed disabled:opacity-35 dark:border-[#27272F] dark:bg-[#1E1E24] dark:text-[#F4F4F6]"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleLoop}
              aria-label="Toggle loop"
              aria-pressed={loopQueue}
              className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl transition-colors ${
                loopQueue
                  ? 'bg-[#FFF1F3] text-[#E11D48] dark:bg-[#E11D48]/20'
                  : 'text-[#5C5A55] hover:bg-[#FAF9F7] hover:text-[#111111] dark:text-[#A1A1AA] dark:hover:bg-[#1E1E24] dark:hover:text-white'
              }`}
            >
              <Repeat className="h-4 w-4" />
            </button>
          </div>

          {/* Secondary Utility Row */}
          <div className="mt-4 flex items-center justify-between border-t border-[#F2F0EC] pt-3.5 dark:border-[#27272F]">
            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#5C5A55] transition-colors hover:bg-[#FAF9F7] hover:text-[#111111] dark:text-[#A1A1AA] dark:hover:bg-[#1E1E24] dark:hover:text-white"
            >
              {playback.muted ? (
                <VolumeX className="h-4 w-4 text-[#E11D48]" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
              <span>{playback.muted ? 'Muted' : 'Audio On'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E3DD] bg-white px-3 text-xs font-medium text-[#5C5A55] transition-colors hover:border-[#E11D48] hover:text-[#111111] dark:border-[#27272F] dark:bg-[#1E1E24] dark:text-[#A1A1AA] dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>Close Player</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right Column: Queue Tracklist */}
      <div className="lg:col-span-7">
        <div className="overflow-hidden rounded-2xl border border-[#E5E3DD] bg-white dark:border-[#27272F] dark:bg-[#141418]">
          <div className="flex items-center justify-between border-b border-[#E5E3DD] px-5 py-3.5 dark:border-[#27272F]">
            <div className="min-w-0">
              <h3 className="font-display truncate text-sm font-bold text-[#111111] dark:text-[#F4F4F6]">
                {queueTitle}
              </h3>
              <p className="font-mono text-[11px] tabular-nums text-[#73716C] dark:text-[#A1A1AA]">
                {currentIndex >= 0
                  ? `Track ${currentIndex + 1} of ${queue.length}`
                  : `${queue.length} tracks`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium text-[#5C5A55] hover:bg-[#FAF9F7] hover:text-[#111111] whitespace-nowrap dark:text-[#A1A1AA] dark:hover:bg-[#1E1E24] dark:hover:text-white"
            >
              Grid View
            </button>
          </div>

          <div
            ref={queueListRef}
            className="max-h-[calc(100vh-11rem)] divide-y divide-[#F2F0EC] overflow-y-auto dark:divide-[#27272F]"
          >
            {queue.map((track, idx) => {
              const active = track.id === playingItem.id;
              const trackLiked = isLiked(track.id);
              const trackChannelTarget = track.channelPath || track.channelTitle || '';
              return (
                <div
                  key={track.id}
                  data-queue-id={track.id}
                  className={`group flex items-center gap-3 px-4 py-2.5 transition-colors ${
                    active
                      ? 'bg-[#FFF1F3] dark:bg-[#E11D48]/15'
                      : 'hover:bg-[#FAF9F7] dark:hover:bg-[#1E1E24]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(track)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                  >
                    <span
                      className={`w-6 shrink-0 text-center font-mono text-xs tabular-nums ${
                        active ? 'font-bold text-[#E11D48]' : 'text-[#73716C] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {active ? (
                        playback.isPlaying ? (
                          <Pause className="mx-auto h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="mx-auto h-3.5 w-3.5 fill-current" />
                        )
                      ) : (
                        idx + 1
                      )}
                    </span>

                    <div
                      className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#EAE7E1] dark:bg-[#1E1E24] ${
                        active ? 'ring-2 ring-[#E11D48]' : ''
                      }`}
                    >
                      {track.thumbnail ? (
                        <img
                          src={track.thumbnail}
                          alt={track.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#73716C]">
                          <Disc3 className="h-4 w-4" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div
                        className={`line-clamp-1 text-sm font-semibold ${
                          active
                            ? 'text-[#BE123C] dark:text-[#FB7185]'
                            : 'text-[#111111] group-hover:text-[#E11D48] dark:text-[#F4F4F6]'
                        }`}
                      >
                        {track.title}
                      </div>

                      <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-[#5C5A55] dark:text-[#A1A1AA]">
                        {track.channelTitle && trackChannelTarget && onOpenChannel ? (
                          <span
                            role="link"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenChannel(trackChannelTarget);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                onOpenChannel(trackChannelTarget);
                              }
                            }}
                            className="truncate font-medium text-[#111111] hover:text-[#E11D48] hover:underline dark:text-[#F4F4F6]"
                          >
                            {track.channelTitle}
                          </span>
                        ) : track.channelTitle ? (
                          <span className="truncate font-medium">{track.channelTitle}</span>
                        ) : null}

                        {track.channelTitle && (track.viewsText || track.duration) && (
                          <span aria-hidden="true">·</span>
                        )}
                        <span className="truncate font-mono tabular-nums">
                          {track.duration || track.viewsText || 'Audio'}
                        </span>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleLike(track)}
                    aria-label={trackLiked ? 'Unlike' : 'Like'}
                    aria-pressed={trackLiked}
                    className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                      trackLiked
                        ? 'text-[#E11D48]'
                        : 'text-[#73716C] hover:bg-[#FAF9F7] hover:text-[#111111] dark:text-[#A1A1AA] dark:hover:bg-[#1E1E24] dark:hover:text-white'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${trackLiked ? 'fill-current' : ''}`} />
                  </button>
                </div>
              );
            })}
          </div>

          {hasMore && onLoadMore && (
            <div className="border-t border-[#E5E3DD] p-3 dark:border-[#27272F]">
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#E11D48] text-xs font-semibold text-white transition-colors hover:bg-[#BE123C] disabled:opacity-50"
              >
                {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{loadingMore ? 'Loading...' : 'Load More Tracks'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
