import { deleteJson, getJson, postJson } from './http';
import type { Concert } from '../types/concert';
import type { SavedEventsResponse } from '../types/wishlist';

export function getSavedEvents(): Promise<SavedEventsResponse> {
  return getJson<SavedEventsResponse>('/api/saved-events');
}

export async function saveEventToWishlist(concert: Concert): Promise<Concert> {
  const data = await postJson<{ event: Concert }>('/api/saved-events', concert);
  return data.event;
}

export async function removeEventFromWishlist(eventId: string): Promise<void> {
  await deleteJson<{ message: string; eventId: string }>(
    `/api/saved-events/${encodeURIComponent(eventId)}`
  );
}