// client/src/components/workspace/GifPickerModal.tsx
// Tenor GIF picker routed through the server proxy (/api/v1/gifs/search) so the API key stays server-side.

import { useState, type FormEvent } from 'react';
import type { GifItem } from '@echosphere/shared';
import { ApiError } from '../../lib/api';
import { searchGifsApi } from '../../lib/v6Api';

interface GifPickerModalProps {
  onClose: () => void;
  onSelectGif: (gifUrl: string) => void;
}

export default function GifPickerModal({ onClose, onSelectGif }: GifPickerModalProps) {
  const [query, setQuery] = useState('');
  const [gifs, setGifs] = useState<GifItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!query.trim()) {
      return;
    }
    setIsSearching(true);
    setError(null);
    try {
      const items = await searchGifsApi(query.trim());
      setGifs(items);
    } catch (err) {
      if (err instanceof ApiError && err.status === 501) {
        setError('GIF search requires TENOR_API_KEY configured on the server.');
      } else {
        setError(err instanceof Error ? err.message : 'GIF search failed.');
      }
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gif-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#3f4147] bg-[#2b2d31] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 id="gif-title" className="text-base font-semibold text-[#f2f3f5]">
            Choose a GIF
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded bg-[#313338] px-2.5 py-1 text-xs text-[#dbdee1]"
          >
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleSearch(e)} className="mt-3 flex gap-2">
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Tenor GIFs…"
            className="flex-1 rounded bg-[#1e1f22] px-3 py-1.5 text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
          />
          <button
            type="submit"
            disabled={isSearching}
            className="cursor-pointer rounded bg-[#5865f2] px-3 py-1.5 text-xs font-medium text-white"
          >
            {isSearching ? '…' : 'Search'}
          </button>
        </form>

        {error && (
          <p className="mt-3 rounded bg-[#da373c]/15 px-3 py-2 text-xs text-[#f27477]">{error}</p>
        )}

        <div className="mt-3 grid max-h-72 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
          {gifs.map((gif) => (
            <button
              key={gif.id}
              type="button"
              onClick={() => {
                onSelectGif(gif.url);
                onClose();
              }}
              className="cursor-pointer overflow-hidden rounded border border-[#3f4147] bg-[#1e1f22] hover:border-[#5865f2]"
            >
              <img src={gif.previewUrl} alt={gif.title} className="h-24 w-full object-cover" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
