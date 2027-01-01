// client/src/components/workspace/SearchModal.tsx
// Full-text message search modal backed by PostgreSQL tsvector + GIN index (/api/v1/search).
// Renders plain text snippets safely (never dangerouslySetInnerHTML).

import { useState, type FormEvent } from 'react';
import type { SearchResultItem } from '@echosphere/shared';
import { searchMessagesApi } from '../../lib/v6Api';

interface SearchModalProps {
  activeServerId?: string;
  onClose: () => void;
  onSelectResult: (result: SearchResultItem) => void;
}

export default function SearchModal({
  activeServerId,
  onClose,
  onSelectResult,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [scopeToServer, setScopeToServer] = useState(Boolean(activeServerId));
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }
    setIsSearching(true);
    setError(null);
    try {
      const items = await searchMessagesApi({
        q: trimmed,
        serverId: scopeToServer ? activeServerId : undefined,
      });
      setResults(items);
      setHasSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="search-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-xl rounded-xl border border-[#3f4147] bg-[#2b2d31] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 id="search-title" className="text-lg font-semibold text-[#f2f3f5]">
            Search Messages
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded bg-[#313338] px-3 py-1.5 text-xs text-[#dbdee1]"
          >
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleSearch(e)} className="mt-4 space-y-2">
          <div className="flex gap-2">
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search messages you can access…"
              className="flex-1 rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] outline-none focus:border-[#5865f2]"
            />
            <button
              type="submit"
              disabled={isSearching}
              className="cursor-pointer rounded-md bg-[#5865f2] px-4 py-2 text-xs font-medium text-white"
            >
              {isSearching ? 'Searching…' : 'Search'}
            </button>
          </div>
          {activeServerId && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#949ba4]">
              <input
                type="checkbox"
                checked={scopeToServer}
                onChange={(e) => setScopeToServer(e.target.checked)}
              />
              Only current server
            </label>
          )}
        </form>

        {error && (
          <p className="mt-3 rounded bg-[#da373c]/15 px-3 py-2 text-xs text-[#f27477]">{error}</p>
        )}

        <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
          {hasSearched && results.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#949ba4]">No matching messages found.</p>
          ) : (
            results.map((item) => (
              <button
                key={item.messageId}
                type="button"
                onClick={() => {
                  onSelectResult(item);
                  onClose();
                }}
                className="block w-full cursor-pointer rounded-md border border-[#3f4147] bg-[#232428] px-3 py-2 text-left hover:bg-[#313338]"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#f2f3f5]">{item.authorUsername}</span>
                  <span className="text-[#949ba4]">
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[#dbdee1]">{item.snippet || item.content}</p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
