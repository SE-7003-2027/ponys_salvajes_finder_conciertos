const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  isPastEventDate,
  mapSavedEventRow,
  splitSavedEvents,
} = require('../lib/saved-events-utils');

describe('saved-events utils', () => {
  it('classifies ISO dates before today as past and today/future/TBA as upcoming', () => {
    assert.equal(isPastEventDate('2025-12-31', '2026-05-01'), true);
    assert.equal(isPastEventDate('2026-05-01', '2026-05-01'), false);
    assert.equal(isPastEventDate('2027-08-20', '2026-05-01'), false);
    assert.equal(isPastEventDate('To be announced', '2026-05-01'), false);
  });

  it('splits and sorts upcoming ascending and past descending', () => {
    const events = [
      { id: '1', artist: 'Oasis', date: '2027-08-24' },
      { id: '2', artist: 'Coldplay', date: '2025-03-10' },
      { id: '3', artist: 'Arctic Monkeys', date: '2026-09-15' },
      { id: '4', artist: 'Tame Impala', date: 'To be announced' },
      { id: '5', artist: 'Rilès', date: '2026-01-20' },
    ];

    const { upcoming, past } = splitSavedEvents(events, new Date(2026, 4, 1));

    assert.deepEqual(
      upcoming.map((e) => e.id),
      ['3', '1', '4']
    );
    assert.deepEqual(
      past.map((e) => e.id),
      ['5', '2']
    );
  });

  it('maps a PostgreSQL saved_event row to a Concert object', () => {
    const mapped = mapSavedEventRow({
      event_id: 'tm-123',
      title: 'Live 2027',
      artist_id: 'art-1',
      artist: 'Oasis',
      venue: 'Allegiant Stadium',
      address: '3333 Al Davis Way',
      city: 'Las Vegas',
      event_date: '2027-08-20',
      ticket_url: 'https://ticketmaster.com/event/tm-123',
      image_url: 'https://img.example/oasis.jpg',
      price_range: '$100 - $300 USD',
    });

    assert.equal(mapped.id, 'tm-123');
    assert.equal(mapped.artistId, 'art-1');
    assert.equal(mapped.date, '2027-08-20');
    assert.equal(mapped.ticketUrl, 'https://ticketmaster.com/event/tm-123');
  });
});