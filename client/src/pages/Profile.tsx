import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IoArrowBackOutline, IoCheckmarkOutline } from 'react-icons/io5';
import { useGenres } from '../hooks/useGenres';
import { FavoriteArtistsCard } from '../components/FavoriteArtistsCard';
import { normalizeArtists, type FavoriteArtist } from '../utils/artists';


const API_BASE_URL = 'http://localhost:3000';

interface AccountProfile {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  isSpotifyLinked: boolean;
}

// Normalize and deduplicate genre slugs returned by the backend
function normalizeGenres(genres: unknown): string[] {
  if (!Array.isArray(genres)) return [];

  const cleaned = genres
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return [...new Set(cleaned)];
}

export function Profile() {
  const navigate = useNavigate();

  // Load music genres from the backend (Ticketmaster-backed with fallback)
  const { genres: availableGenres } = useGenres();

  // State for account info, genres, and initial favorite artists
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [savedGenres, setSavedGenres] = useState<string[]>([]);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [initialArtists, setInitialArtists] = useState<FavoriteArtist[]>([]);

  // UI feedback states for account loading and genre preferences
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Clear session token and redirect to login on unauthorized responses
  const handleUnauthorized = useCallback(() => {
    localStorage.removeItem('token');
    navigate('/');
  }, [navigate]);

  // Load account info, saved genres, and saved favorite artists on mount
  useEffect(() => {
    const token = localStorage.getItem('token');

    if (!token) {
      navigate('/');
      return;
    }

    let isMounted = true;

    const loadProfileData = async () => {
      try {
        const headers = { Authorization: `Bearer ${token}` };

        const [profileRes, prefsRes, artistsRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/account/profile`, { headers }),
          fetch(`${API_BASE_URL}/api/preferences`, { headers }),
          fetch(`${API_BASE_URL}/api/preferences/artists`, { headers }),
        ]);

        if (
          profileRes.status === 401 ||
          prefsRes.status === 401 ||
          artistsRes.status === 401
        ) {
          handleUnauthorized();
          return;
        }

        if (!profileRes.ok || !prefsRes.ok || !artistsRes.ok) {
          throw new Error('Failed to load profile information.');
        }

        const profileData = (await profileRes.json()) as AccountProfile;
        const prefsData = (await prefsRes.json()) as { genres?: unknown };
        const artistsData = (await artistsRes.json()) as { artists?: unknown };

        const validGenres = normalizeGenres(prefsData.genres);
        const validArtists = normalizeArtists(artistsData.artists);

        if (isMounted) {
          setProfile(profileData);
          setSavedGenres(validGenres);
          setSelectedGenres(validGenres);
          setInitialArtists(validArtists);
        }
      } catch (error) {
        console.error('Error loading profile:', error);
        if (isMounted) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'Could not load your profile.',
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadProfileData();

    return () => {
      isMounted = false;
    };
  }, [navigate, handleUnauthorized]);

  // Toggle a genre chip in the local selection
  const toggleGenre = (genre: string) => {
    setSuccessMessage('');
    setErrorMessage('');

    setSelectedGenres((prev) =>
      prev.includes(genre)
        ? prev.filter((item) => item !== genre)
        : [...prev, genre],
    );
  };

  // Reset local genre selection before saving
  const handleClearSelection = () => {
    setSuccessMessage('');
    setErrorMessage('');
    setSelectedGenres([]);
  };

  // Persist the currently selected genres to the backend
  const handleSavePreferences = async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      handleUnauthorized();
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const response = await fetch(`${API_BASE_URL}/api/preferences`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ genres: selectedGenres }),
      });

      if (response.status === 401) {
        handleUnauthorized();
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Error saving music preferences.');
      }

      const updatedGenres = normalizeGenres(data.genres);
      setSavedGenres(updatedGenres);
      setSelectedGenres(updatedGenres);
      setSuccessMessage('Music preferences saved successfully!');
    } catch (error) {
      console.error('Error saving preferences:', error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Error saving music preferences.',
      );
    } finally {
      setSaving(false);
    }
  };

  // Redirect to Spotify OAuth to link the account
  const handleSpotifyLink = () => {
    const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
    const redirectUri = 'http://127.0.0.1:5173/spotify/callback';
    const scope = 'user-read-private user-read-email user-top-read';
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

  // Detect unsaved changes regardless of selection order
  const hasChanges =
    selectedGenres.length !== savedGenres.length ||
    selectedGenres.some((genre) => !savedGenres.includes(genre));

  return (
    <main className="min-h-screen bg-black text-white font-sans p-6">
      <div className="max-w-3xl mx-auto w-full flex flex-col gap-6">
        <header className="border-b border-line pb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Link
              to="/home"
              className="text-sm text-gray-400 hover:text-white transition-colors inline-flex items-center gap-1.5 w-fit"
            >
              <IoArrowBackOutline className="w-4 h-4" />
              Back to Home
            </Link>
            <h1 className="text-2xl font-bold tracking-tight">My Profile</h1>
          </div>

          {/* Spotify connection status */}
          {profile &&
            (profile.isSpotifyLinked ? (
              <div
                className="
                  px-4 py-2 rounded-lg
                  bg-[#1DB954]/20 border border-[#1DB954]
                  text-[#1DB954] font-bold text-sm
                  flex items-center gap-2
                "
              >
                <IoCheckmarkOutline className="w-4 h-4" />
                Spotify Connected
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSpotifyLink}
                className="
                  px-4 py-2 rounded-lg
                  bg-[#1DB954] hover:bg-[#1ed760]
                  text-black font-bold text-sm
                  transition-colors shadow-md cursor-pointer
                "
              >
                Link Spotify Account
              </button>
            ))}
        </header>

        {loading ? (
          <div className="text-center py-12 font-mono text-gray-400">
            Loading profile...
          </div>
        ) : (
          <>
            {/* Account info card (read-only foundation for Sprint 5) */}
            {profile && (
              <section className="bg-surface border border-line rounded-xl p-6 flex flex-col gap-4">
                <h2 className="text-lg font-semibold">Account Details</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-mono text-gray-400 uppercase">
                      Name
                    </span>
                    <span className="text-white font-medium">
                      {profile.firstName} {profile.lastName}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-mono text-gray-400 uppercase">
                      Email
                    </span>
                    <span className="text-white font-medium">
                      {profile.email}
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* Manual music preferences card */}
            <section className="bg-surface border border-line rounded-xl p-6 flex flex-col gap-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <h2 className="text-lg font-semibold">Music Preferences</h2>
                  <p className="text-sm text-gray-400">
                    Choose your favorite genres to personalize concert
                    recommendations
                    {profile && !profile.isSpotifyLinked
                      ? ' even without linking Spotify.'
                      : ' alongside your Spotify account.'}
                  </p>
                </div>

                <span className="text-xs font-mono text-gray-400 bg-black/60 border border-line rounded-md px-2.5 py-1 shrink-0">
                  {selectedGenres.length} / {availableGenres.length} selected
                </span>
              </div>

              {/* Multi-select genre chips */}
              <div className="flex flex-wrap gap-2.5">
                {availableGenres.map((genre) => {
                  const isSelected = selectedGenres.includes(genre.value);

                  return (
                    <button
                      key={genre.value}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => toggleGenre(genre.value)}
                      className={`
                        px-3.5 py-2 rounded-lg text-sm font-mono border
                        transition-colors cursor-pointer flex items-center gap-1.5
                        ${
                          isSelected
                            ? 'bg-brand/30 border-brand text-white'
                            : 'bg-black/40 border-line text-gray-300 hover:border-gray-500 hover:text-white'
                        }
                      `}
                    >
                      {isSelected && (
                        <IoCheckmarkOutline className="w-4 h-4 text-brand" />
                      )}
                      {genre.label}
                    </button>
                  );
                })}
              </div>

              {/* Feedback messages */}
              {errorMessage && (
                <p className="text-red-400 text-sm font-medium">
                  {errorMessage}
                </p>
              )}

              {successMessage && (
                <p className="text-emerald-400 text-sm font-medium">
                  {successMessage}
                </p>
              )}

              {/* Action buttons */}
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={handleClearSelection}
                  disabled={selectedGenres.length === 0 || saving}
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
                  onClick={handleSavePreferences}
                  disabled={!hasChanges || saving}
                  className="
                    px-5 py-2 rounded-lg text-sm font-semibold
                    bg-brand hover:bg-brand-hover text-white
                    disabled:opacity-40 disabled:cursor-not-allowed
                    cursor-pointer transition-colors shadow-md
                  "
                >
                  {saving ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </section>

            {/* Manual favorite artists and bands card */}
            <FavoriteArtistsCard
              initialArtists={initialArtists}
              onUnauthorized={handleUnauthorized}
            />
          </>
        )}
      </div>
    </main>
  );
}
