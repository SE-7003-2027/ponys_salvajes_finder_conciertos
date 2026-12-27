import type { Concert } from '../types/concert';
import type {
  TicketmasterAttraction,
  TicketmasterClassification,
  TicketmasterEvent,
} from '../types/ticketmasterEvent';

// Re-export so existing imports from this module keep working
export type { TicketmasterAttraction };

const TM_BASE_URL = 'https://app.ticketmaster.com/discovery/v2';
const TM_API_KEY = import.meta.env.VITE_TICKETMASTER_API_KEY ?? '';
const PAGE_SIZE = 12;

interface EventsResponse {
  _embedded?: { events?: TicketmasterEvent[] };
}

export interface EventFilters {
  city: string;
  startDate: string;
  endDate: string;
  genre: string;
}

// Generic wrapper for Ticketmaster Discovery API GET requests
async function tmGet<T>(
  path: string,
  params: Record<string, string> = {},
): Promise<T> {
  const query = new URLSearchParams({
    ...params,
    apikey: TM_API_KEY,
  });

  const response = await fetch(`${TM_BASE_URL}${path}?${query.toString()}`);

  if (!response.ok) {
    throw new Error(`Ticketmaster responded with ${response.status}`);
  }

  return (await response.json()) as T;
}

interface ClassifiedEntity {
  name?: string;
  classifications?: TicketmasterClassification[];
}

// Verify that an event or attraction belongs to the music segment
export function isMusicEntity(entity: ClassifiedEntity): boolean {
  const cls =
    entity.classifications?.find((c) => c.primary) ??
    entity.classifications?.[0];

  if (!cls) return false;

  const segment = cls.segment?.name?.toLowerCase() ?? '';
  const genre = cls.genre?.name?.toLowerCase() ?? '';
  const subGenre = cls.subGenre?.name?.toLowerCase() ?? '';

  if (genre === 'venue' || subGenre === 'venue') return false;
  if (segment === 'miscellaneous') return false;
  if (genre === 'other') return false;
  if (!genre && !segment) return false;

  return segment === 'music';
}

// Check whether an event matches the search query by title or musical artist name
export function eventMatchesByArtistOrTitle(
  event: TicketmasterEvent,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  if ((event.name ?? '').toLowerCase().includes(q)) return true;

  const venues = event._embedded?.venues ?? [];

  const venueNames = new Set(
    venues.map((v) => (v.name ?? '').toLowerCase()).filter(Boolean),
  );

  for (const a of event._embedded?.attractions ?? []) {
    const name = (a.name ?? '').toLowerCase();

    if (!name) continue;
    if (venueNames.has(name)) continue;
    if (!isMusicEntity(a)) continue;

    if (name.includes(q)) return true;
  }

  return false;
}

// Exact local-date range filter to remove boundary events pulled by the UTC buffer
function eventMatchesDateRange(
  event: TicketmasterEvent,
  startDate: string,
  endDate: string,
): boolean {
  if (!startDate && !endDate) return true;

  const eventDate = event.dates?.start?.localDate;
  if (!eventDate) return false;

  if (startDate && eventDate < startDate) return false;
  if (endDate && eventDate > endDate) return false;

  return true;
}

// Build Ticketmaster query parameters so filtering happens before the page size cap
function buildFilterParams(
  filters?: EventFilters,
): Record<string, string> {
  const params: Record<string, string> = {};

  if (filters?.city?.trim()) {
    params.city = filters.city.trim();
  }

  // Send the selected genre directly to Ticketmaster so it handles genre/subgenre matching
  const genre = filters?.genre?.trim();
  if (genre) {
    params.segmentName = 'Music';
    params.classificationName = genre;
  } else {
    params.classificationName = 'music';
  }

  // Tight UTC buffer (-14h / +12h) covers UTC+14 through UTC-12 while reducing
  // off-date events competing for the 12-result quota
  if (filters?.startDate) {
    const start = new Date(`${filters.startDate}T00:00:00Z`);
    start.setUTCHours(start.getUTCHours() - 14);
    params.startDateTime = start.toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  if (filters?.endDate) {
    const end = new Date(`${filters.endDate}T23:59:59Z`);
    end.setUTCHours(end.getUTCHours() + 12);
    params.endDateTime = end.toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  return params;
}

// Fetch music events using optional keyword search and server-side filters
export async function fetchMusicEvents(
  keyword?: string,
  filters?: EventFilters,
): Promise<TicketmasterEvent[]> {
  const params: Record<string, string> = {
    size: String(PAGE_SIZE),
    ...buildFilterParams(filters),
  };

  if (keyword?.trim()) {
    params.keyword = keyword.trim();
  }

  const data = await tmGet<EventsResponse>('/events.json', params);
  const events = data._embedded?.events ?? [];

  const filtered = events.filter((event) =>
    eventMatchesDateRange(
      event,
      filters?.startDate ?? '',
      filters?.endDate ?? '',
    ),
  );

  return keyword?.trim()
    ? filtered.filter((event) =>
        eventMatchesByArtistOrTitle(event, keyword),
      )
    : filtered;
}

interface SuggestionsResponse {
  _embedded?: {
    events?: TicketmasterEvent[];
    attractions?: TicketmasterAttraction[];
  };
}

export interface TicketmasterSuggestions {
  events: TicketmasterEvent[];
  attractions: TicketmasterAttraction[];
}

// Fetch autocomplete event and artist suggestions restricted to music
export async function fetchMusicSuggestions(
  keyword: string,
): Promise<TicketmasterSuggestions> {
  const data = await tmGet<SuggestionsResponse>('/suggest', {
    keyword,
    size: '5',
    includeSpellcheck: 'yes',
    classificationName: 'music',
  });

  return {
    events: (data._embedded?.events ?? []).filter((e) =>
      eventMatchesByArtistOrTitle(e, keyword),
    ),
    attractions: (data._embedded?.attractions ?? []).filter((a) =>
      isMusicEntity(a),
    ),
  };
}

// Fetch music events for a specific Ticketmaster attraction with server-side filters
export async function fetchMusicEventsByAttraction(
  attractionId: string,
  filters?: EventFilters,
): Promise<TicketmasterEvent[]> {
  const params: Record<string, string> = {
    attractionId,
    size: String(PAGE_SIZE),
    ...buildFilterParams(filters),
  };

  const data = await tmGet<EventsResponse>('/events.json', params);
  const events = data._embedded?.events ?? [];

  return events.filter((event) =>
    eventMatchesDateRange(
      event,
      filters?.startDate ?? '',
      filters?.endDate ?? '',
    ),
  );
}

// Fetch details for a single Ticketmaster attraction by ID
export function fetchAttraction(
  artistId: string,
): Promise<TicketmasterAttraction> {
  return tmGet<TicketmasterAttraction>(
    `/attractions/${artistId}.json`,
  );
}

// Map raw Ticketmaster events into the app's Concert view model
export function mapEvents(rawEvents: TicketmasterEvent[]): Concert[] {
  return rawEvents.map((event): Concert => {
    const venueObj = event._embedded?.venues?.[0];

    const address =
      venueObj?.address?.line1 || 'Address available at venue';

    const imageUrl =
      event.images?.find((img) => img.ratio === '16_9')?.url ||
      event.images?.[0]?.url ||
      '';

    const priceObj = event.priceRanges?.[0];

    const priceRange = priceObj
      ? `$${priceObj.min} - $${priceObj.max} ${priceObj.currency || 'USD'}`
      : 'Check site for prices';

    return {
      id: event.id,
      title: event.name,
      artistId: event._embedded?.attractions?.[0]?.id || '',
      artist: event._embedded?.attractions?.[0]?.name || event.name,
      venue: venueObj?.name || 'Venue not specified',
      city:
        venueObj?.city?.name ||
        event.place?.city?.name ||
        'City not specified',
      date: event.dates?.start?.localDate || 'To be announced',
      ticketUrl: event.url || 'https://www.ticketmaster.com/',
      address,
      imageUrl,
      priceRange,
    };
  });
}
