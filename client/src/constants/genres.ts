// Canonical music genres shared across search filters and user preferences
export const MUSIC_GENRES = [
  { value: 'alternative', label: 'Alternative' },
  { value: 'blues', label: 'Blues' },
  { value: 'classical', label: 'Classical' },
  { value: 'country', label: 'Country' },
  { value: 'dance/electronic', label: 'Dance / Electronic' },
  { value: 'folk', label: 'Folk' },
  { value: 'hip-hop/rap', label: 'Hip-Hop / Rap' },
  { value: 'jazz', label: 'Jazz' },
  { value: 'latin', label: 'Latin' },
  { value: 'metal', label: 'Metal' },
  { value: 'pop', label: 'Pop' },
  { value: 'r&b', label: 'R&B' },
  { value: 'reggae', label: 'Reggae' },
  { value: 'rock', label: 'Rock' },
  { value: 'world', label: 'World' },
] as const;

export type MusicGenre = (typeof MUSIC_GENRES)[number]['value'];

export interface GenreOption {
  readonly value: MusicGenre | '';
  readonly label: string;
}

// Flat list of valid genre slugs (useful for validation and state checks)
export const MUSIC_GENRE_VALUES: readonly MusicGenre[] = MUSIC_GENRES.map(
  (genre) => genre.value,
);
