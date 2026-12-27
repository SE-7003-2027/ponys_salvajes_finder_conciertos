import { useEffect, useState } from 'react';
import { MUSIC_GENRES } from '../constants/genres';

const API_BASE_URL = 'http://localhost:3000';

export interface GenreItem {
  readonly value: string;
  readonly label: string;
}

// Module-level cache so Filter and Profile share a single backend fetch per session
let cachedGenres: readonly GenreItem[] | null = null;
let pendingGenresRequest: Promise<readonly GenreItem[]> | null = null;

// Validate the payload shape returned by GET /api/genres
function parseGenres(payload: unknown): GenreItem[] {
  if (!Array.isArray(payload)) return [];

  return payload.filter((item): item is GenreItem => {
    if (!item || typeof item !== 'object') return false;
    const candidate = item as Record<string, unknown>;
    return (
      typeof candidate.value === 'string' &&
      candidate.value.trim().length > 0 &&
      typeof candidate.label === 'string' &&
      candidate.label.trim().length > 0
    );
  });
}

// Fetch genres once and reuse the in-flight promise across concurrent mounts
async function loadGenres(): Promise<readonly GenreItem[]> {
  if (cachedGenres) return cachedGenres;

  if (!pendingGenresRequest) {
    pendingGenresRequest = (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/genres`);
        if (!response.ok) {
          throw new Error(`Genres endpoint responded with ${response.status}`);
        }

        const data = (await response.json()) as { genres?: unknown };
        const parsed = parseGenres(data.genres);

        if (parsed.length > 0) {
          cachedGenres = parsed;
          return parsed;
        }
      } catch (error) {
        console.error('Error loading genres from API, using fallback:', error);
      } finally {
        pendingGenresRequest = null;
      }

      return MUSIC_GENRES;
    })();
  }

  return pendingGenresRequest;
}

// Provide Ticketmaster-backed music genres with the local list as initial fallback
export function useGenres() {
  const [genres, setGenres] = useState<readonly GenreItem[]>(
    () => cachedGenres ?? MUSIC_GENRES,
  );
  const [loading, setLoading] = useState<boolean>(cachedGenres === null);

  useEffect(() => {
    if (cachedGenres) {
      setGenres(cachedGenres);
      setLoading(false);
      return;
    }

    let isMounted = true;

    loadGenres().then((nextGenres) => {
      if (isMounted) {
        setGenres(nextGenres);
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  return { genres, loading };
}
