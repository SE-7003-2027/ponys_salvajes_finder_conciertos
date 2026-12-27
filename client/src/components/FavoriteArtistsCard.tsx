import { useState, useEffect, useRef } from 'react';
import {
  IoCheckmarkOutline,
  IoCloseOutline,
  IoSearchOutline,
} from 'react-icons/io5';
import { useDebounce } from '../hooks/useDebounce';
import {
  fetchMusicSuggestions,
  type TicketmasterAttraction,
} from '../services/ticketmaster';

const API_BASE_URL = 'http://localhost:3000';
const ARTIST_SEARCH_DEBOUNCE_MS = 400;
const MIN_ARTIST_QUERY_LENGTH = 2;

export interface FavoriteArtist {
  id: string;
  name: string;
  imageUrl: string | null;
}

interface FavoriteArtistsCardProps {
  initialArtists: FavoriteArtist[];
  onUnauthorized: () => void;
}

// Normalize and deduplicate favorite artists returned by the backend
export function normalizeArtists(artists: unknown): FavoriteArtist[] {
  if (!Array.isArray(artists)) return [];

  const uniqueById = new Map<string, FavoriteArtist>();

  for (const item of artists) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Record<string, unknown>;
    const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
    const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
    if (!id || !name) continue;

    const imageUrl =
      typeof candidate.imageUrl === 'string' && candidate.imageUrl.trim()
        ? candidate.imageUrl.trim()
        : null;

    if (!uniqueById.has(id)) {
      uniqueById.set(id, { id, name, imageUrl });
    }
  }

  return [...uniqueById.values()];
}

// Pick the preferred thumbnail URL from a Ticketmaster attraction
function getAttractionImage(attraction: TicketmasterAttraction): string | null {
  return (
    attraction.images?.find((img) => img.ratio === '16_9')?.url ||
    attraction.images?.[0]?.url ||
    null
  );
}

// Read the primary genre label when present to help distinguish similar artist names
function getAttractionGenre(attraction: TicketmasterAttraction): string | null {
  const cls =
    attraction.classifications?.find((c) => c.primary) ??
    attraction.classifications?.[0];
  const genre = cls?.genre?.name?.trim();
  if (!genre || genre.toLowerCase() === 'undefined') return null;
  return genre;
}

export function FavoriteArtistsCard({
  initialArtists,
  onUnauthorized,
}: FavoriteArtistsCardProps) {
  const [savedArtists, setSavedArtists] =
    useState<FavoriteArtist[]>(initialArtists);
  const [selectedArtists, setSelectedArtists] =
    useState<FavoriteArtist[]>(initialArtists);

  // Artist autocomplete search states
  const [artistQuery, setArtistQuery] = useState('');
  const [artistResults, setArtistResults] = useState<TicketmasterAttraction[]>(
    [],
  );
  const [artistSearching, setArtistSearching] = useState(false);
  const [artistSearchError, setArtistSearchError] = useState('');
  const [isArtistDropdownOpen, setIsArtistDropdownOpen] = useState(false);
  const artistSearchRef = useRef<HTMLDivElement>(null);

  const debouncedArtistQuery = useDebounce(
    artistQuery,
    ARTIST_SEARCH_DEBOUNCE_MS,
  );

  // UI feedback states for saving
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Keep local state in sync when initialArtists updates from the parent
  useEffect(() => {
    setSavedArtists(initialArtists);
    setSelectedArtists(initialArtists);
  }, [initialArtists]);

  // Search music artists/bands on Ticketmaster when the debounced query changes
  useEffect(() => {
    const trimmed = debouncedArtistQuery.trim();

    if (trimmed.length < MIN_ARTIST_QUERY_LENGTH) {
      setArtistResults([]);
      setArtistSearching(false);
      setArtistSearchError('');
      return;
    }

    let isCancelled = false;
    setArtistSearching(true);
    setArtistSearchError('');

    fetchMusicSuggestions(trimmed)
      .then(({ attractions }) => {
        if (isCancelled) return;

        const uniqueById = new Map<string, TicketmasterAttraction>();
        for (const attraction of attractions) {
          if (attraction.id && !uniqueById.has(attraction.id)) {
            uniqueById.set(attraction.id, attraction);
          }
        }

        setArtistResults([...uniqueById.values()]);
      })
      .catch((error) => {
        console.error('Error searching artists:', error);
        if (!isCancelled) {
          setArtistResults([]);
          setArtistSearchError('Could not search artists right now.');
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setArtistSearching(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [debouncedArtistQuery]);

  // Close the artist suggestions dropdown when clicking outside its container
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        artistSearchRef.current &&
        !artistSearchRef.current.contains(event.target as Node)
      ) {
        setIsArtistDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Add an artist/band from Ticketmaster suggestions to local selection
  const handleAddArtist = (attraction: TicketmasterAttraction) => {
    setSuccessMessage('');
    setErrorMessage('');

    setSelectedArtists((prev) => {
      if (prev.some((item) => item.id === attraction.id)) {
        return prev;
      }

      return [
        ...prev,
        {
          id: attraction.id,
          name: attraction.name,
          imageUrl: getAttractionImage(attraction),
        },
      ];
    });

    setArtistQuery('');
    setArtistResults([]);
    setIsArtistDropdownOpen(false);
  };

  // Remove a single artist/band chip from local selection
  const handleRemoveArtist = (artistId: string) => {
    setSuccessMessage('');
    setErrorMessage('');
    setSelectedArtists((prev) => prev.filter((item) => item.id !== artistId));
  };

  // Reset local favorite artists before saving
  const handleClearArtists = () => {
    setSuccessMessage('');
    setErrorMessage('');
    setSelectedArtists([]);
  };

  // Persist the currently selected favorite artists/bands to the backend
  const handleSaveArtists = async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      onUnauthorized();
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const response = await fetch(`${API_BASE_URL}/api/preferences/artists`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ artists: selectedArtists }),
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Error saving favorite artists.');
      }

      const updatedArtists = normalizeArtists(data.artists);
      setSavedArtists(updatedArtists);
      setSelectedArtists(updatedArtists);
      setSuccessMessage('Favorite artists saved successfully!');
    } catch (error) {
      console.error('Error saving favorite artists:', error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Error saving favorite artists.',
      );
    } finally {
      setSaving(false);
    }
  };

  // Detect unsaved changes regardless of selection order
  const hasChanges =
    selectedArtists.length !== savedArtists.length ||
    selectedArtists.some(
      (artist) => !savedArtists.some((saved) => saved.id === artist.id),
    );

  const showArtistDropdown =
    isArtistDropdownOpen && artistQuery.trim().length >= MIN_ARTIST_QUERY_LENGTH;

  return (
    <section className="bg-surface border border-line rounded-xl p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">
            Favorite Artists &amp; Bands
          </h2>
          <p className="text-sm text-gray-400">
            Search and select specific artists or bands from Ticketmaster to
            follow their upcoming concerts.
          </p>
        </div>

        <span className="text-xs font-mono text-gray-400 bg-black/60 border border-line rounded-md px-2.5 py-1 shrink-0">
          {selectedArtists.length} selected
        </span>
      </div>

      {/* Ticketmaster artist autocomplete input */}
      <div ref={artistSearchRef} className="relative">
        <div className="relative flex items-center">
          <IoSearchOutline className="w-4 h-4 text-gray-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={artistQuery}
            onChange={(e) => {
              setArtistQuery(e.target.value);
              setIsArtistDropdownOpen(true);
            }}
            onFocus={() => {
              if (artistQuery.trim().length >= MIN_ARTIST_QUERY_LENGTH) {
                setIsArtistDropdownOpen(true);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsArtistDropdownOpen(false);
              }
            }}
            placeholder="Search artists or bands (e.g. TWICE, Calvin Harris)..."
            aria-label="Search artists or bands"
            className="
              w-full rounded-lg bg-black/50 border border-line
              pl-9 pr-9 py-2.5 text-sm font-mono text-white
              placeholder:text-gray-500 placeholder:font-sans
              focus:outline-1 focus:outline-brand caret-brand
            "
          />
          {artistQuery && (
            <button
              type="button"
              onClick={() => {
                setArtistQuery('');
                setArtistResults([]);
                setIsArtistDropdownOpen(false);
              }}
              aria-label="Clear artist search"
              className="
                absolute right-2.5 p-1 text-gray-400
                hover:text-white transition-colors cursor-pointer
              "
            >
              <IoCloseOutline className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Dropdown results */}
        {showArtistDropdown && (
          <div
            className="
              absolute left-0 right-0 top-full mt-2 z-20
              max-h-72 overflow-y-auto rounded-lg
              bg-black/95 backdrop-blur-md border border-line shadow-2xl
              p-2 flex flex-col gap-1
            "
          >
            {artistSearching ? (
              <p className="text-xs font-mono text-gray-400 px-3 py-2">
                Searching Ticketmaster...
              </p>
            ) : artistSearchError ? (
              <p className="text-xs font-mono text-red-400 px-3 py-2">
                {artistSearchError}
              </p>
            ) : artistResults.length === 0 ? (
              <p className="text-xs font-mono text-gray-500 px-3 py-2">
                No music artists found for "{artistQuery.trim()}".
              </p>
            ) : (
              artistResults.map((attraction) => {
                const isAdded = selectedArtists.some(
                  (item) => item.id === attraction.id,
                );
                const imageUrl = getAttractionImage(attraction);
                const genreLabel = getAttractionGenre(attraction);

                return (
                  <button
                    key={attraction.id}
                    type="button"
                    disabled={isAdded}
                    onClick={() => handleAddArtist(attraction)}
                    className={`
                      w-full flex items-center justify-between gap-3
                      rounded-md px-3 py-2 text-left transition-colors
                      ${
                        isAdded
                          ? 'bg-brand/15 text-gray-400 cursor-default'
                          : 'hover:bg-gray-500/20 text-white cursor-pointer'
                      }
                    `}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={attraction.name}
                          className="w-9 h-9 rounded-full object-cover shrink-0 border border-line"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-surface border border-line flex items-center justify-center text-xs font-mono text-gray-400 shrink-0">
                          {attraction.name.charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-medium truncate">
                          {attraction.name}
                        </span>
                        {genreLabel && (
                          <span className="text-xs font-mono text-gray-400 truncate">
                            {genreLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {isAdded ? (
                      <span className="text-xs font-mono text-brand flex items-center gap-1 shrink-0">
                        <IoCheckmarkOutline className="w-4 h-4" />
                        Added
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-gray-400 shrink-0">
                        Add
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Selected artist chips */}
      {selectedArtists.length === 0 ? (
        <p className="text-sm font-mono text-gray-500">
          No favorite artists added yet.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2.5">
          {selectedArtists.map((artist) => (
            <div
              key={artist.id}
              className="
                pl-2 pr-2.5 py-1.5 rounded-lg text-sm font-mono
                border border-brand bg-brand/20 text-white
                flex items-center gap-2
              "
            >
              {artist.imageUrl ? (
                <img
                  src={artist.imageUrl}
                  alt={artist.name}
                  className="w-6 h-6 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-black/60 border border-line flex items-center justify-center text-xs text-gray-300 shrink-0">
                  {artist.name.charAt(0).toUpperCase()}
                </div>
              )}

              <span>{artist.name}</span>

              <button
                type="button"
                onClick={() => handleRemoveArtist(artist.id)}
                aria-label={`Remove ${artist.name}`}
                className="
                  text-gray-300 hover:text-white
                  transition-colors cursor-pointer flex items-center
                "
              >
                <IoCloseOutline className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Feedback messages */}
      {errorMessage && (
        <p className="text-red-400 text-sm font-medium">{errorMessage}</p>
      )}

      {successMessage && (
        <p className="text-emerald-400 text-sm font-medium">{successMessage}</p>
      )}

      {/* Action buttons */}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
        <button
          type="button"
          onClick={handleClearArtists}
          disabled={selectedArtists.length === 0 || saving}
          className="
            px-4 py-2 rounded-lg text-sm font-semibold
            bg-black/40 border border-line text-gray-300
            hover:text-white hover:border-gray-500
            disabled:opacity-40 disabled:cursor-not-allowed
            cursor-pointer transition-colors
          "
        >
          Clear All
        </button>

        <button
          type="button"
          onClick={handleSaveArtists}
          disabled={!hasChanges || saving}
          className="
            px-5 py-2 rounded-lg text-sm font-semibold
            bg-brand hover:bg-brand-hover text-white
            disabled:opacity-40 disabled:cursor-not-allowed
            cursor-pointer transition-colors shadow-md
          "
        >
          {saving ? 'Saving...' : 'Save Artists'}
        </button>
      </div>
    </section>
  );
}
