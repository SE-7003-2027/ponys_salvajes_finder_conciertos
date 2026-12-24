import { readCache, writeCache } from './cache';
import { INITIAL_MOCK_CONCERTS } from '../mocks/concerts.mock';
import { fetchMusicEvents, fetchMusicEventsByAttraction, fetchMusicSuggestions,
         eventMatchesByArtistOrTitle, mapEvents, type EventFilters, } from './ticketmaster';
import type { Concert } from '../types/concert';

const CACHE_KEY = 'recommended_concerts_cache';
const CACHE_TIME = 1000 * 60 * 60;

export async function getRecommendedEvents(): Promise<Concert[]> {
  const cached = readCache<Concert[]>(CACHE_KEY, CACHE_TIME);

  if (cached && cached.length > 0) {
    return cached;
  }

  try {
    const concerts = mapEvents(await fetchMusicEvents());

    writeCache(CACHE_KEY, concerts);

    return concerts;
  } catch (error) {
    console.warn(
      'Falló la carga de recomendados en vivo, usando mocks:',
      error,
    );

    return INITIAL_MOCK_CONCERTS;
  }
}

export async function searchEvents(
  query: string,
  filters?: EventFilters,
): Promise<Concert[]> {
  const q = query.trim();

  const hasFilters = !!(
    filters?.city?.trim() ||
    filters?.startDate ||
    filters?.endDate ||
    filters?.genre
  );

  if (!q && !hasFilters) return [];

  if (!q) {
    try {
      const events = await fetchMusicEvents(undefined, filters);
      return mapEvents(events).slice(0, 12);
    } catch (error) {
      console.error('Filter-only search failed', error);
      return [];
    }
  }

  try {
    const suggestions = await fetchMusicSuggestions(q);

    const [keywordEvents, attractionEvents] = await Promise.all([
      fetchMusicEvents(q, filters),

      Promise.all(
        suggestions.attractions
          .slice(0, 2)
          .map((attraction) =>
            fetchMusicEventsByAttraction(attraction.id, filters),
          ),
      ),
    ]);

    const events = [...keywordEvents, ...attractionEvents.flat()];

    const uniqueEvents = [
      ...new Map(events.map((e) => [e.id, e])).values(),
    ];

    return mapEvents(uniqueEvents).slice(0, 12);
  } catch (error) {
    console.error('The suggestion endpoint has failed', error);

    try {
      return mapEvents(await fetchMusicEvents(q, filters));
    } catch (fallbackError) {
      console.error('Event searching has failed', fallbackError);
      return [];
    }
  }
}