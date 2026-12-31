import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { IoHeart } from 'react-icons/io5';
import { Navbar } from '../components/Navbar';
import { ConcertGrid } from '../components/ConcertGrid';
import { PersonalizedRecommendations } from '../components/PersonalizedRecommendations';
import { Filter } from '../components/Filter';

import {
  getRecommendedEvents,
  searchEvents,
} from '../services/event-service';

import {
  mapEvents,
  fetchMusicEvents,
  type EventFilters,
} from '../services/ticketmaster';

import { useDebounce } from '../hooks/useDebounce';
import { useWishlist } from '../hooks/useWishlist';

import type { SearchSuggestion } from '../components/SearchBar';
import type { Concert } from '../types/concert';

const SEARCH_DEBOUNCE_MS = 400;
const MIN_QUERY_LENGTH = 3;

export function Home() {
  const [concerts, setConcerts] = useState<Concert[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);

  const [filtersOpen, setFiltersOpen] = useState(false);

  const [filters, setFilters] = useState<EventFilters>({
    city: '',
    startDate: '',
    endDate: '',
    genre: '',
  });

  const { upcoming, past } = useWishlist();
  const totalSaved = upcoming.length + past.length;

  const debouncedQuery = useDebounce(query, SEARCH_DEBOUNCE_MS);

  const hasFilters = Object.values(filters).some(Boolean);

  const handleSuggestionsChange = useCallback(
    (next: SearchSuggestion[], isLoading: boolean) => {
      setSuggestions(next);
      setSuggestionsLoading(isLoading);
    },
    [],
  );

  // Estado de conexión con Spotify.
  const [isSpotifyLinked, setIsSpotifyLinked] = useState(false);

  // Verificar si el usuario tiene Spotify vinculado.
  useEffect(() => {
    const checkSpotifyStatus = async () => {
      const token = localStorage.getItem('token');

      if (!token) return;

      try {
        const response = await fetch(
          'http://localhost:3000/api/account/status',
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        if (response.ok) {
          const data = await response.json();
          setIsSpotifyLinked(data.isSpotifyLinked);
        }
      } catch (error) {
        console.error('Error checking Spotify status:', error);
      }
    };

    checkSpotifyStatus();
  }, []);

  // Buscar conciertos según el texto y los filtros seleccionados.
  useEffect(() => {
    // Si no hay filtros y existen sugerencias,
    // dejamos que SearchBar muestre sus resultados.
    if (
      !hasFilters &&
      (suggestions.length > 0 || suggestionsLoading)
    ) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    setLoading(true);

    const shouldSearch =
      debouncedQuery.trim().length >= MIN_QUERY_LENGTH;

    const loadEvents = async () => {
      try {
        let results: Concert[];

        if (shouldSearch) {
          // Búsqueda por artista o nombre del concierto.
          results = await searchEvents(debouncedQuery, filters);
        } else if (hasFilters) {
          // Búsqueda únicamente con filtros.
          const rawEvents = await fetchMusicEvents(undefined, filters);
          results = mapEvents(rawEvents);
        } else {
          // Recomendaciones normales.
          results = await getRecommendedEvents();
        }

        if (isMounted) {
          setConcerts(results);
        }
      } catch (error) {
        console.error('Error loading concerts:', error);

        if (isMounted) {
          setConcerts([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadEvents();

    return () => {
      isMounted = false;
    };
  }, [
    debouncedQuery,
    suggestions.length,
    suggestionsLoading,
    filters,
    hasFilters,
  ]);

  // Convertir las sugerencias de eventos a Concert.
  const suggestionConcerts: Concert[] = suggestions
    .filter(
      (s): s is { kind: 'event'; item: any } =>
        s.kind === 'event',
    )
    .map((s) => mapEvents([s.item])[0]);

  // Las sugerencias no deben reemplazar resultados filtrados.
  const showSuggestionGrid =
    !hasFilters &&
    (suggestions.length > 0 || suggestionsLoading);

  const gridConcerts = showSuggestionGrid
    ? suggestionConcerts
    : concerts;

  // Vincular cuenta de Spotify.
  const handleSpotifyLink = () => {
    const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID;

    const redirectUri =
      'http://127.0.0.1:5173/spotify/callback';

    const scope =
      'user-read-private user-read-email user-top-read';

    const state = 'link';

    const authUrl =
      `https://accounts.spotify.com/authorize?` +
      `client_id=${clientId}` +
      `&response_type=code` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&scope=${encodeURIComponent(scope)}` +
      `&state=${state}`;

    window.location.href = authUrl;
  };

  return (
    <main className="min-h-screen bg-black text-white font-sans p-6">
      <div className="max-w-6xl mx-auto w-full">
        <header className="
          border-b border-line pb-6 mb-8
          flex flex-col md:flex-row
          justify-between items-start md:items-center gap-4
        ">
          <div className="w-full md:w-auto">
            <h1 className="text-2xl font-bold mb-4">
              Concert Finder 🐴
            </h1>

            <div className="flex items-center gap-2">
              <div className="w-full md:w-96">
                <Navbar
                  query={query}
                  onSearch={setQuery}
                  onSuggestionsChange={handleSuggestionsChange}
                />
              </div>

              <Filter
                isOpen={filtersOpen}
                onClick={() =>
                  setFiltersOpen((prev) => !prev)
                }
                onApply={setFilters}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/wishlist"
              className="
                px-4 py-2 rounded-lg
                border border-line bg-surface-raised
                hover:border-accent hover:text-accent
                text-white font-semibold text-sm
                transition-colors flex items-center gap-2
              "
            >
              <IoHeart className="h-4 w-4 text-accent" />
              <span>Wishlist</span>
              {totalSaved > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-accent/20 text-accent text-xs font-bold">
                  {totalSaved}
                </span>
              )}
            </Link>

            {/* Estado de conexión de Spotify. */}
            {isSpotifyLinked ? (
              <div className="
                px-4 py-2 rounded-lg
                bg-[#1DB954]/20 border border-[#1DB954]
                text-[#1DB954] font-bold text-sm
                flex items-center gap-2
              ">
                <span>✓</span>
                Spotify Connected
              </div>
            ) : (
              <button
                onClick={handleSpotifyLink}
                className="
                  px-4 py-2 rounded-lg
                  bg-[#1DB954] hover:bg-[#1ed760]
                  text-black font-bold text-sm
                  transition-colors shadow-md
                  flex items-center gap-2 cursor-pointer
                "
              >
                Link Spotify Account
              </button>
            )}
          </div>
        </header>

        <PersonalizedRecommendations
          enabled={isSpotifyLinked}
          isSearching={
            query.trim().length >= MIN_QUERY_LENGTH
          }
        />

        {/* Resultados de conciertos. */}
        {loading || (!hasFilters && suggestionsLoading) ? (
          <div className="
            text-center py-10
            font-mono text-gray-400
          ">
            Looking for real concerts...
          </div>
        ) : gridConcerts.length === 0 ? (
          <div className="
            text-center py-10
            font-mono text-gray-500
          ">
            {query.trim() || hasFilters
              ? 'No concerts were found with the selected criteria.'
              : 'No recommended concerts available at the moment.'}
          </div>
        ) : (
          <ConcertGrid concerts={gridConcerts} />
        )}
      </div>
    </main>
  );
}