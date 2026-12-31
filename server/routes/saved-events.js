const { Router } = require('express');
const jwt = require('jsonwebtoken');
const { mapSavedEventRow, splitSavedEvents } = require('../lib/saved-events-utils');

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.accountId = decoded.accountId;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

function createSavedEventsRouter(pool) {
  const router = Router();

  router.use(authenticateToken);

  router.get('/', async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT event_id, title, artist_id, artist, venue, address, city,
                event_date, ticket_url, image_url, price_range
         FROM saved_event
         WHERE account_id = $1
         ORDER BY saved_at DESC`,
        [req.accountId]
      );

      const events = result.rows.map(mapSavedEventRow);
      const { upcoming, past } = splitSavedEvents(events);

      return res.json({ events, upcoming, past });
    } catch (error) {
      console.error(`[saved-events] GET failed: ${error.message}`);
      return res.status(500).json({ error: 'Could not load saved events' });
    }
  });

  router.post('/', async (req, res) => {
    const {
      id,
      title = null,
      artistId = '',
      artist,
      venue,
      address = null,
      city = null,
      date,
      ticketUrl,
      imageUrl = null,
      priceRange = null,
    } = req.body ?? {};

    if (!id || !artist || !venue || !date || !ticketUrl) {
      return res.status(400).json({ error: 'Missing required event fields' });
    }

    try {
      const result = await pool.query(
        `INSERT INTO saved_event (
           account_id, event_id, title, artist_id, artist, venue,
           address, city, event_date, ticket_url, image_url, price_range
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (account_id, event_id)
         DO UPDATE SET
           title = EXCLUDED.title,
           artist_id = EXCLUDED.artist_id,
           artist = EXCLUDED.artist,
           venue = EXCLUDED.venue,
           address = EXCLUDED.address,
           city = EXCLUDED.city,
           event_date = EXCLUDED.event_date,
           ticket_url = EXCLUDED.ticket_url,
           image_url = EXCLUDED.image_url,
           price_range = EXCLUDED.price_range
         RETURNING event_id, title, artist_id, artist, venue, address, city,
                   event_date, ticket_url, image_url, price_range`,
        [
          req.accountId,
          String(id),
          title,
          String(artistId),
          String(artist),
          String(venue),
          address,
          city,
          String(date),
          String(ticketUrl),
          imageUrl,
          priceRange,
        ]
      );

      return res.status(201).json({ event: mapSavedEventRow(result.rows[0]) });
    } catch (error) {
      console.error(`[saved-events] POST failed: ${error.message}`);
      return res.status(500).json({ error: 'Could not save event' });
    }
  });

  router.delete('/:eventId', async (req, res) => {
    const { eventId } = req.params;

    if (!eventId) {
      return res.status(400).json({ error: 'Invalid event id' });
    }

    try {
      await pool.query(
        'DELETE FROM saved_event WHERE account_id = $1 AND event_id = $2',
        [req.accountId, eventId]
      );

      return res.json({ message: 'Event removed from wishlist', eventId });
    } catch (error) {
      console.error(`[saved-events] DELETE failed: ${error.message}`);
      return res.status(500).json({ error: 'Could not remove saved event' });
    }
  });

  return router;
}

module.exports = createSavedEventsRouter;