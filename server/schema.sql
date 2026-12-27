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


CREATE TABLE account_genre (
    account_id INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE,
    genre VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (account_id, genre)
);


CREATE TABLE account_artist (
    account_id INTEGER NOT NULL REFERENCES account(id) ON DELETE CASCADE,
    artist_id VARCHAR(50) NOT NULL,
    artist_name VARCHAR(255) NOT NULL,
    image_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (account_id, artist_id)
);
