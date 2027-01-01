import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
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

import type { Concert } from '../types/concert';

const SEARCH_DEBOUNCE_MS = 400;
const MIN_QUERY_LENGTH = 3;

export function Home() {
  const [concerts, setConcerts] = useState<Concert[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [filtersOpen, setFiltersOpen] = useState(false);

  const [filters, setFilters] = useState<EventFilters>({
    city: '',
    startDate: '',
    endDate: '',
    genre: '',
  });

  const debouncedQuery = useDebounce(query, SEARCH_DEBOUNCE_MS);

  const hasFilters = Object.values(filters).some(Boolean);

  // Keep a stable no-op callback so Navbar suggestions stay in its dropdown
  // without overriding the main concert grid
  const handleSuggestionsChange = useCallback(() => {}, []);

  // Spotify connection status
  const [isSpotifyLinked, setIsSpotifyLinked] = useState(false);

  // Check whether the user has a linked Spotify account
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

  // Fetch concerts based on the search query and selected filters
  useEffect(() => {
    let isMounted = true;

    const shouldSearch =
      debouncedQuery.trim().length >= MIN_QUERY_LENGTH;

    const loadEvents = async () => {
      setLoading(true);

      try {
        let results: Concert[];

        if (shouldSearch) {
          // Search by artist or concert name
          results = await searchEvents(debouncedQuery, filters);
        } else if (hasFilters) {
          // Filter-only search
          const rawEvents = await fetchMusicEvents(undefined, filters);
          results = mapEvents(rawEvents);
        } else {
          // Default recommended events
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

    const timerId = window.setTimeout(loadEvents, 0);

    return () => {
      isMounted = false;
      window.clearTimeout(timerId);
    };
  }, [debouncedQuery, filters, hasFilters]);

  // Redirect to Spotify OAuth to link the account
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
            {/* Link to user profile and manual music preferences */}
            <Link
              to="/profile"
              className="
                px-4 py-2 rounded-lg
                bg-surface/50 hover:bg-gray-500/10
                border border-line
                text-white font-semibold text-sm
                transition-colors
                flex items-center gap-2
              "
            >
              Profile
            </Link>

            {/* Spotify connection status */}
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

        {/* Concert results */}
        {loading ? (
          <div className="
            text-center py-10
            font-mono text-gray-400
          ">
            Looking for real concerts...
          </div>
        ) : concerts.length === 0 ? (
          <div className="
            text-center py-10
            font-mono text-gray-500
          ">
            {query.trim() || hasFilters
              ? 'No concerts were found with the selected criteria.'
              : 'No recommended concerts available at the moment.'}
          </div>
        ) : (
          <ConcertGrid concerts={concerts} />
        )}
      </div>
    </main>
  );
}
