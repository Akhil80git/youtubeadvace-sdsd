import {
  ArrowUpRight,
  Disc3,
  Loader2,
  Play,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChannelInfo, ChannelTabResponse, MediaItem } from '../types';
import { safeFetchJson } from '../utils/api';

interface ChannelPreviewModalProps {
  channelQuery: string;
  followedIds: Set<string>;
  followedPaths: Set<string>;
  onToggleFollow: (channel: ChannelInfo) => void;
  onPlayItem: (item: MediaItem, queue: MediaItem[]) => void;
  onOpenFullChannel: (channelPath: string) => void;
  onClose: () => void;
}

export function ChannelPreviewModal({
  channelQuery,
  followedIds,
  followedPaths,
  onToggleFollow,
  onPlayItem,
  onOpenFullChannel,
  onClose,
}: ChannelPreviewModalProps) {
  const [channel, setChannel] = useState<ChannelInfo | null>(null);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setChannel(null);
    setItems([]);

    async function load() {
      try {
        const data = await safeFetchJson<ChannelTabResponse>(
          `/api/channel?q=${encodeURIComponent(channelQuery)}&tab=videos`
        );
        if (cancelled) return;
        const tagged = (data.items || []).slice(0, 8).map((it) => ({
          ...it,
          channelTitle: it.channelTitle || data.channel.title,
          channelPath: it.channelPath || data.channel.path,
        }));
        setChannel(data.channel);
        setItems(tagged);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load channel details.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [channelQuery]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isFollowed = channel
    ? followedIds.has(channel.id || channel.path) || followedPaths.has(channel.path)
    : false;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={channel ? `${channel.title} channel preview` : 'Channel preview'}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#E5E3DD] bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl dark:border-[#27272F] dark:bg-[#141418]"
      >
        {/* Top Mobile Drag Handle */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-[#D8D5CE] dark:bg-[#27272F]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#F2F0EC] px-4 py-3.5 sm:px-5 dark:border-[#27272F]">
          <div className="min-w-0">
            <h2 className="font-display truncate text-base font-bold text-[#111111] dark:text-[#F4F4F6]">
              {channel ? channel.title : 'Channel'}
            </h2>
            <p className="truncate text-xs text-[#5C5A55] dark:text-[#A1A1AA]">
              Follow or preview without stopping playback
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close channel popup"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#5C5A55] transition-colors hover:bg-[#FAF9F7] hover:text-[#111111] dark:text-[#A1A1AA] dark:hover:bg-[#1E1E24] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-sm text-[#5C5A55] dark:text-[#A1A1AA]">
              <Loader2 className="mb-2.5 h-6 w-6 animate-spin text-[#E11D48]" />
              <span>Loading channel...</span>
            </div>
          ) : error || !channel ? (
            <div className="rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/5 p-4 text-center text-sm text-[#BE123C] dark:text-[#FDA4AF]">
              {error || 'Channel could not be loaded.'}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Channel Profile Row + Primary Follow CTA */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3.5">
                  {channel.avatar ? (
                    <img
                      src={channel.avatar}
                      alt={channel.title}
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 shrink-0 rounded-full border border-[#E5E3DD] bg-[#F2F0EC] object-cover dark:border-[#27272F] dark:bg-[#1E1E24]"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#FFE4E8] font-display text-xl font-bold text-[#BE123C] dark:bg-[#27272F] dark:text-white">
                      {channel.title.charAt(0).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-lg font-bold text-[#111111] dark:text-[#F4F4F6]">
                      {channel.title}
                    </div>
                    <p className="mt-0.5 truncate text-xs tabular-nums text-[#5C5A55] dark:text-[#A1A1AA]">
                      {[channel.handle, channel.subscribersText, channel.videoCountText]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleFollow(channel)}
                    aria-pressed={isFollowed}
                    className={`inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors sm:h-10 sm:flex-initial whitespace-nowrap ${
                      isFollowed
                        ? 'border-[#E11D48] bg-[#FFF1F3] text-[#BE123C] hover:bg-[#FFE4E8] dark:bg-[#E11D48]/20 dark:text-[#FB7185]'
                        : 'border-[#E11D48] bg-[#E11D48] text-white hover:bg-[#BE123C]'
                    }`}
                  >
                    {isFollowed ? (
                      <UserCheck className="h-4 w-4" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    <span>{isFollowed ? 'Following' : 'Follow'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onOpenFullChannel(channel.path);
                      onClose();
                    }}
                    title="Open full channel page"
                    className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E5E3DD] bg-[#FAF9F7] px-3.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#E11D48] hover:text-[#E11D48] sm:h-10 whitespace-nowrap dark:border-[#27272F] dark:bg-[#1E1E24] dark:text-[#F4F4F6]"
                  >
                    <span>Open Full</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {channel.description && (
                <p className="line-clamp-2 text-xs leading-relaxed text-[#5C5A55] dark:text-[#A1A1AA]">
                  {channel.description}
                </p>
              )}

              {/* Quick Preview of Latest Uploads */}
              {items.length > 0 && (
                <div className="border-t border-[#F2F0EC] pt-4 dark:border-[#27272F]">
                  <div className="mb-2.5 flex items-center justify-between">
                    <h3 className="font-display text-xs font-semibold text-[#5C5A55] dark:text-[#A1A1AA]">
                      Latest from {channel.title}
                    </h3>
                    <span className="font-mono text-[11px] tabular-nums text-[#73716C] dark:text-[#A1A1AA]">
                      {items.length} picks
                    </span>
                  </div>

                  <ul className="divide-y divide-[#F2F0EC] dark:divide-[#27272F]">
                    {items.map((vid) => (
                      <li key={vid.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onPlayItem(vid, items);
                            onClose();
                          }}
                          className="group flex min-h-[56px] w-full cursor-pointer items-center gap-3 py-2 text-left transition-colors hover:bg-[#FAF9F7] dark:hover:bg-[#1E1E24]"
                        >
                          <div className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-lg bg-[#EAE7E1] dark:bg-[#1E1E24]">
                            {vid.thumbnail ? (
                              <img
                                src={vid.thumbnail}
                                alt={vid.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#73716C]">
                                <Disc3 className="h-4 w-4" />
                              </div>
                            )}
                            {vid.duration && (
                              <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.5 font-mono text-[9px] tabular-nums text-white">
                                {vid.duration}
                              </span>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="line-clamp-2 text-xs font-semibold leading-snug text-[#111111] group-hover:text-[#E11D48] dark:text-[#F4F4F6]">
                              {vid.title}
                            </div>
                            {(vid.viewsText || vid.publishedText) && (
                              <div className="mt-0.5 truncate text-[11px] tabular-nums text-[#73716C] dark:text-[#A1A1AA]">
                                {[vid.viewsText, vid.publishedText].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </div>

                          <Play className="h-3.5 w-3.5 shrink-0 text-[#73716C] group-hover:text-[#E11D48] dark:text-[#A1A1AA]" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
