export interface FavoriteArtist {
  id: string;
  name: string;
  imageUrl: string | null;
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
