CREATE TABLE account (
    id SERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    spotify_id VARCHAR(255) UNIQUE,
    spotify_access_token TEXT,
    spotify_refresh_token TEXT
);
CREATE TABLE IF NOT EXISTS saved_event (
    id SERIAL PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE,
    event_id VARCHAR(255) NOT NULL,
    title VARCHAR(255),
    artist_id VARCHAR(255) NOT NULL DEFAULT '',
    artist VARCHAR(255) NOT NULL,
    venue VARCHAR(255) NOT NULL,
    address VARCHAR(255),
    city VARCHAR(150),
    event_date VARCHAR(50) NOT NULL,
    ticket_url TEXT NOT NULL,
    image_url TEXT,
    price_range VARCHAR(150),
    saved_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (account_id, event_id)
);