import type { Concert } from './concert';

export type WishlistTab = 'upcoming' | 'past';

export interface SavedEventsResponse {
  events: Concert[];
  upcoming: Concert[];
  past: Concert[];
}