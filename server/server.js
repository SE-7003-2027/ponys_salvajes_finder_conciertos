require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const artistsRouter = require('./routes/artists');
const crypto = require('crypto'); // Native Node.js module for encryption

const app = express();
app.use(express.json()); // Parse incoming JSON requests
app.use(cors()); // Enable Cross-Origin Resource Sharing

// Artist music: Spotify link, player and discography
app.use('/api/artists', artistsRouter);

// Database connection pool setup using environment variables
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: 5432,
});

// Fallback music genres used if TICKETMASTER_API_KEY is missing or the API is unreachable
const FALLBACK_GENRES = [
  { value: 'alternative', label: 'Alternative' },
  { value: 'blues', label: 'Blues' },
  { value: 'classical', label: 'Classical' },
  { value: 'country', label: 'Country' },
  { value: 'dance/electronic', label: 'Dance/Electronic' },
  { value: 'folk', label: 'Folk' },
  { value: 'hip-hop/rap', label: 'Hip-Hop/Rap' },
  { value: 'jazz', label: 'Jazz' },
  { value: 'latin', label: 'Latin' },
  { value: 'metal', label: 'Metal' },
  { value: 'pop', label: 'Pop' },
  { value: 'r&b', label: 'R&B' },
  { value: 'reggae', label: 'Reggae' },
  { value: 'rock', label: 'Rock' },
  { value: 'world', label: 'World' },
];

const GENRES_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const EXCLUDED_GENRE_NAMES = new Set(['undefined', 'other']);

let cachedGenres = null;
let genresCacheExpiresAt = 0;
let pendingGenresFetch = null;

// Fetch music genres from Ticketmaster Discovery API with in-memory caching
async function getMusicGenres() {
  if (cachedGenres && Date.now() < genresCacheExpiresAt) {
    return cachedGenres;
  }

  const apiKey = process.env.TICKETMASTER_API_KEY;
  if (!apiKey) {
    console.warn('TICKETMASTER_API_KEY is not set; using fallback genres.');
    return FALLBACK_GENRES;
  }

  // Share a single in-flight request across concurrent callers
  if (pendingGenresFetch) {
    return pendingGenresFetch;
  }

  pendingGenresFetch = (async () => {
    try {
      const response = await fetch(
        `https://app.ticketmaster.com/discovery/v2/classifications.json?size=100&apikey=${encodeURIComponent(apiKey)}`
      );

      if (!response.ok) {
        throw new Error(`Ticketmaster responded with ${response.status}`);
      }

      const data = await response.json();
      const classifications = data?._embedded?.classifications ?? [];
      const musicClassification = classifications.find(
        (entry) => entry.segment?.name?.trim().toLowerCase() === 'music'
      );

      const rawGenres = musicClassification?.segment?._embedded?.genres ?? [];
      const uniqueByValue = new Map();

      for (const genre of rawGenres) {
        const label = typeof genre?.name === 'string' ? genre.name.trim() : '';
        if (!label) continue;

        const value = label.toLowerCase();
        if (EXCLUDED_GENRE_NAMES.has(value)) continue;

        if (!uniqueByValue.has(value)) {
          uniqueByValue.set(value, { value, label });
        }
      }

      const genres = [...uniqueByValue.values()].sort((a, b) =>
        a.label.localeCompare(b.label)
      );

      if (genres.length === 0) {
        throw new Error('No music genres returned by Ticketmaster');
      }

      cachedGenres = genres;
      genresCacheExpiresAt = Date.now() + GENRES_CACHE_TTL_MS;
      return genres;
    } catch (error) {
      console.error('Error fetching genres from Ticketmaster:', error.message);
      return cachedGenres ?? FALLBACK_GENRES;
    } finally {
      pendingGenresFetch = null;
    }
  })();

  return pendingGenresFetch;
}

// Allow only nullish or valid http/https image URLs when persisting favorite artists
function sanitizeImageUrl(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;

  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    return trimmed;
  } catch {
    return undefined;
  }
}

// --- Encryption Utilities ---
// Ensure this key is defined in your server/.env file (must be exactly 32 bytes for AES-256)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'default_key_must_be_changed_32b';
const IV_LENGTH = 16; // Initialization vector length for AES

// Encrypts plain text (like Spotify tokens) into a secure hex string using AES-256-CBC
function encrypt(text) {
  if (!text) return null;
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY.padEnd(32).slice(0, 32)), iv);
  let encrypted = cipher.update(text);
  encrypted = Buffer.concat([encrypted, cipher.final()]);
  return iv.toString('hex') + ':' + encrypted.toString('hex'); // Store IV alongside the encrypted data
}

// Decrypts the hex string back into plain text for API usage
function decrypt(text) {
  if (!text) return null;
  const textParts = text.split(':');
  const iv = Buffer.from(textParts.shift(), 'hex');
  const encryptedText = Buffer.from(textParts.join(':'), 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY.padEnd(32).slice(0, 32)), iv);
  let decrypted = decipher.update(encryptedText);
  decrypted = Buffer.concat([decrypted, decipher.final()]);
  return decrypted.toString();
}
// ----------------------------

// Middleware: Verify Bearer JWT and attach accountId to the request
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const [scheme, token] = authHeader ? authHeader.split(' ') : [];

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.accountId = decoded.accountId;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// Public endpoint: Retrieve music genres from Ticketmaster (cached in memory)
app.get('/api/genres', async (req, res) => {
  const genres = await getMusicGenres();
  res.json({ genres });
});

// Register a new user account with hashed passwords
app.post('/api/register', async (req, res) => {
  const { firstName, lastName, email, password } = req.body;
  try {
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const result = await pool.query(
      'INSERT INTO account (first_name, last_name, email, password) VALUES ($1, $2, $3, $4) RETURNING id, email',
      [firstName, lastName, email, hashedPassword]
    );
    res.status(201).json({ message: 'Account registered successfully', account: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(400).json({ error: 'Email already exists' });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Standard email/password login generating a JSON Web Token (JWT)
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const result = await pool.query('SELECT * FROM account WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const userAccount = result.rows[0];

    // Verify that the provided password matches the hashed one in the database
    const isMatch = await bcrypt.compare(password, userAccount.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate an application session token valid for 2 hours
    const token = jwt.sign(
      { accountId: userAccount.id },
      process.env.JWT_SECRET,
      { expiresIn: '2h' }
    );
    res.json({ message: 'Authentication successful', token });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Helper Function: Exchanges the OAuth authorization code for Spotify profile and tokens
async function getSpotifyData(code) {
  // 1. Request access and refresh tokens from Spotify
  const tokenResponse = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': 'Basic ' + Buffer.from(process.env.SPOTIFY_CLIENT_ID + ':' + process.env.SPOTIFY_CLIENT_SECRET).toString('base64')
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: code,
      redirect_uri: process.env.SPOTIFY_REDIRECT_URI
    })
  });

  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok) throw new Error('Error fetching Spotify token');

  // 2. Fetch user profile data using the newly acquired access token
  const profileResponse = await fetch('https://api.spotify.com/v1/me', {
    headers: { 'Authorization': 'Bearer ' + tokenData.access_token }
  });
  const profile = await profileResponse.json();

  // Return both profile and tokens to process them in the respective endpoint
  return { profile, tokenData };
}

// Endpoint 1: Link Spotify account to an existing active session
app.post('/api/spotify/link', authenticateToken, async (req, res) => {
  const { code } = req.body;

  try {
    // 1. Retrieve user ID and tokens from Spotify using the authorization code
    const { profile, tokenData } = await getSpotifyData(code);

    // 2. Encrypt the Spotify tokens before storing them in the database for security
    const encryptedAccessToken = encrypt(tokenData.access_token);
    const encryptedRefreshToken = encrypt(tokenData.refresh_token);

    // 3. Update the account record with the spotify_id and the encrypted tokens
    await pool.query(
      'UPDATE account SET spotify_id = $1, spotify_access_token = $2, spotify_refresh_token = $3 WHERE id = $4',
      [profile.id, encryptedAccessToken, encryptedRefreshToken, req.accountId]
    );

    res.json({ message: 'Spotify account linked successfully' });
  } catch (error) {
    console.error('Spotify link error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Endpoint 2: Log in OR register directly using Spotify OAuth
app.post('/api/spotify/login', async (req, res) => {
  const { code } = req.body;
  try {
    const { profile, tokenData } = await getSpotifyData(code);

    // 1. Check if an account already exists with this spotify_id
    let result = await pool.query('SELECT * FROM account WHERE spotify_id = $1', [profile.id]);
    let userAccount = result.rows[0];

    // 2. If no account matches spotify_id, check by email or create a new user account
    if (!userAccount) {
      const emailUser = profile.email || `${profile.id}@spotify.com`;
      const emailResult = await pool.query('SELECT * FROM account WHERE email = $1', [emailUser]);

      if (emailResult.rows.length > 0) {
        // Existing user matching by email: link Spotify account
        userAccount = emailResult.rows[0];
      } else {
        // New user: parse display name
        const nameParts = (profile.display_name || 'Spotify User').trim().split(' ');
        const firstName = nameParts[0] || 'Spotify';
        const lastName = nameParts.slice(1).join(' ') || 'User';

        // Generate a random dummy hashed password to satisfy PostgreSQL NOT NULL constraint
        const randomPassword = crypto.randomBytes(16).toString('hex');
        const dummyPasswordHash = await bcrypt.hash(randomPassword, 10);

        const newAccount = await pool.query(
          'INSERT INTO account (first_name, last_name, email, password, spotify_id) VALUES ($1, $2, $3, $4, $5) RETURNING *',
          [firstName, lastName, emailUser, dummyPasswordHash, profile.id]
        );
        userAccount = newAccount.rows[0];
      }
    }

    // 3. Encrypt access and refresh tokens
    const encryptedAccessToken = encrypt(tokenData.access_token);
    const encryptedRefreshToken = tokenData.refresh_token
      ? encrypt(tokenData.refresh_token)
      : userAccount.spotify_refresh_token;

    // 4. Update the account record with spotify_id and encrypted tokens
    await pool.query(
      'UPDATE account SET spotify_id = $1, spotify_access_token = $2, spotify_refresh_token = $3 WHERE id = $4',
      [profile.id, encryptedAccessToken, encryptedRefreshToken, userAccount.id]
    );

    // 5. Generate application session JWT
    const token = jwt.sign(
      { accountId: userAccount.id },
      process.env.JWT_SECRET,
      { expiresIn: '2h' }
    );

    res.json({ message: 'Authentication successful', token });
  } catch (error) {
    console.error('Spotify Auth Error:', error);
    res.status(500).json({ error: 'Error authenticating with Spotify' });
  }
});

// Endpoint 3: Check current user's account status (e.g., verify if Spotify is linked)
app.get('/api/account/status', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT spotify_id FROM account WHERE id = $1', [req.accountId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isLinked = result.rows[0].spotify_id !== null;
    res.json({ isSpotifyLinked: isLinked });
  } catch (error) {
    console.error('Account status error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Endpoint 4: Get current user's basic profile (read-only foundation for Sprint 5)
app.get('/api/account/profile', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, first_name, last_name, email, spotify_id FROM account WHERE id = $1',
      [req.accountId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = result.rows[0];
    res.json({
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      email: user.email,
      isSpotifyLinked: user.spotify_id !== null,
    });
  } catch (error) {
    console.error('Profile fetch error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Endpoint 5: Retrieve the authenticated user's manually saved music genres
app.get('/api/preferences', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT genre FROM account_genre WHERE account_id = $1 ORDER BY genre ASC',
      [req.accountId]
    );

    res.json({ genres: result.rows.map((row) => row.genre) });
  } catch (error) {
    console.error('Error fetching preferences:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Endpoint 6: Replace the authenticated user's manually saved music genres
app.put('/api/preferences', authenticateToken, async (req, res) => {
  const genres = req.body?.genres;

  if (!Array.isArray(genres)) {
    return res.status(400).json({ error: 'genres must be an array' });
  }

  const availableGenres = await getMusicGenres();
  const allowedGenres = new Set(availableGenres.map((genre) => genre.value));

  const normalized = genres.map((item) =>
    typeof item === 'string' ? item.trim().toLowerCase() : null
  );

  if (normalized.some((item) => item === null || !allowedGenres.has(item))) {
    const invalidGenres = genres.filter(
      (item) => typeof item !== 'string' || !allowedGenres.has(item.trim().toLowerCase())
    );
    return res.status(400).json({ error: 'Invalid genre values', invalidGenres });
  }

  const uniqueGenres = [...new Set(normalized)].sort();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM account_genre WHERE account_id = $1', [req.accountId]);

    if (uniqueGenres.length > 0) {
      await client.query(
        'INSERT INTO account_genre (account_id, genre) SELECT $1::integer, g FROM UNNEST($2::text[]) AS g',
        [req.accountId, uniqueGenres]
      );
    }

    await client.query('COMMIT');
    res.json({
      message: 'Music preferences updated successfully',
      genres: uniqueGenres,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error updating preferences:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
});

// Endpoint 7: Retrieve the authenticated user's manually saved favorite artists/bands
app.get('/api/preferences/artists', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT artist_id, artist_name, image_url FROM account_artist WHERE account_id = $1 ORDER BY artist_name ASC',
      [req.accountId]
    );

    res.json({
      artists: result.rows.map((row) => ({
        id: row.artist_id,
        name: row.artist_name,
        imageUrl: row.image_url,
      })),
    });
  } catch (error) {
    console.error('Error fetching favorite artists:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Endpoint 8: Replace the authenticated user's manually saved favorite artists/bands
app.put('/api/preferences/artists', authenticateToken, async (req, res) => {
  const artists = req.body?.artists;

  if (!Array.isArray(artists)) {
    return res.status(400).json({ error: 'artists must be an array' });
  }

  const normalized = [];
  const seenIds = new Set();

  for (const item of artists) {
    if (!item || typeof item !== 'object') {
      return res.status(400).json({ error: 'Each artist must be an object with id and name' });
    }

    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const imageUrl = sanitizeImageUrl(item.imageUrl);

    if (!id || id.length > 50 || !name || name.length > 255 || imageUrl === undefined) {
      return res.status(400).json({ error: 'Invalid artist values' });
    }

    if (!seenIds.has(id)) {
      seenIds.add(id);
      normalized.push({ id, name, imageUrl });
    }
  }

  normalized.sort((a, b) => a.name.localeCompare(b.name));
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM account_artist WHERE account_id = $1', [req.accountId]);

    if (normalized.length > 0) {
      const artistIds = normalized.map((artist) => artist.id);
      const artistNames = normalized.map((artist) => artist.name);
      const imageUrls = normalized.map((artist) => artist.imageUrl);

      await client.query(
        `INSERT INTO account_artist (account_id, artist_id, artist_name, image_url)
         SELECT $1::integer, a.artist_id, a.artist_name, a.image_url
         FROM UNNEST($2::text[], $3::text[], $4::text[]) AS a(artist_id, artist_name, image_url)`,
        [req.accountId, artistIds, artistNames, imageUrls]
      );
    }

    await client.query('COMMIT');
    res.json({
      message: 'Favorite artists updated successfully',
      artists: normalized,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error updating favorite artists:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
});

app.get('/api/spotify/top-artists', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT spotify_access_token FROM account WHERE id = $1',
      [req.accountId]
    );

    const encryptedToken = result.rows[0]?.spotify_access_token;
    if (!encryptedToken) return res.json({ artists: [] });

    const accessToken = decrypt(encryptedToken);

    const response = await fetch(
      'https://api.spotify.com/v1/me/top/artists?limit=10&time_range=medium_term',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (!response.ok) {
      return res.status(502).json({ error: 'Spotify session expired' });
    }

    const data = await response.json();

    res.json({
      artists: (data.items ?? []).map((artist) => ({
        id: artist.id,
        name: artist.name,
        url: artist.external_urls?.spotify ?? '',
        image: artist.images?.[0] ?? null,
      })),
    });
  } catch (error) {
    console.error('Spotify top artists error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Start the server only when run directly, so tests can import the app
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

module.exports = app;
