const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function getTodayDateString(referenceDate = new Date()) {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const day = String(referenceDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isPastEventDate(eventDate, today = getTodayDateString()) {
  if (!ISO_DATE_PATTERN.test(String(eventDate ?? ''))) {
    return false;
  }
  return eventDate < today;
}

function mapSavedEventRow(row) {
  return {
    id: row.event_id,
    title: row.title ?? undefined,
    artistId: row.artist_id ?? '',
    artist: row.artist,
    venue: row.venue,
    address: row.address ?? undefined,
    city: row.city ?? undefined,
    date: row.event_date,
    ticketUrl: row.ticket_url,
    imageUrl: row.image_url ?? undefined,
    priceRange: row.price_range ?? undefined,
  };
}

function splitSavedEvents(events, referenceDate = new Date()) {
  const today = getTodayDateString(referenceDate);
  const upcoming = [];
  const past = [];

  for (const event of events) {
    if (isPastEventDate(event.date, today)) {
      past.push(event);
    } else {
      upcoming.push(event);
    }
  }

  upcoming.sort((a, b) => {
    const aHasDate = ISO_DATE_PATTERN.test(a.date);
    const bHasDate = ISO_DATE_PATTERN.test(b.date);
    if (aHasDate && bHasDate) return a.date.localeCompare(b.date);
    if (aHasDate) return -1;
    if (bHasDate) return 1;
    return a.artist.localeCompare(b.artist);
  });

  past.sort((a, b) => b.date.localeCompare(a.date));

  return { upcoming, past };
}

module.exports = {
  getTodayDateString,
  isPastEventDate,
  mapSavedEventRow,
  splitSavedEvents,
};