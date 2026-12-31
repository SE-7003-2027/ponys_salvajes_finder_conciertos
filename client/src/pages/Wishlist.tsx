import { useState } from 'react';
import { Link } from 'react-router-dom';
import { IoHeart } from 'react-icons/io5';
import { ConcertCard } from '../components/ConcertCard';
import { useWishlist } from '../hooks/useWishlist';
import type { WishlistTab } from '../types/wishlist';

export function Wishlist() {
  const { upcoming, past, loading, error } = useWishlist();
  const [activeTab, setActiveTab] = useState<WishlistTab>('upcoming');

  const visibleEvents = activeTab === 'upcoming' ? upcoming : past;

  return (
    <main className="min-h-screen bg-black text-white font-sans px-6 py-8">
      <div className="max-w-6xl mx-auto w-full">
        <header className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <Link
              to="/home"
              className="text-xs text-gray-400 hover:text-accent transition-colors inline-block mb-2"
            >
              ← Back to Home
            </Link>
            <h1 className="text-3xl font-bold flex items-center gap-2.5">
              <IoHeart className="text-accent h-7 w-7" />
              Saved Events
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              Keep track of your upcoming concerts and revisit past saved shows.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-surface border border-line rounded-lg p-1">
            <button
              type="button"
              onClick={() => setActiveTab('upcoming')}
              className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'upcoming'
                  ? 'bg-brand text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Upcoming ({upcoming.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('past')}
              className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'past'
                  ? 'bg-brand text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Past ({past.length})
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {loading && visibleEvents.length === 0 ? (
          <p className="text-gray-400 text-sm">Loading your saved events...</p>
        ) : visibleEvents.length === 0 ? (
          <section className="bg-surface border border-line rounded-xl p-10 text-center">
            <p className="text-gray-300 font-medium mb-2">
              {activeTab === 'upcoming'
                ? 'You have no upcoming saved events yet.'
                : 'You have no past saved events yet.'}
            </p>
            <p className="text-xs text-gray-400 mb-5">
              {activeTab === 'upcoming'
                ? 'Tap the Save button on any concert card to build your wishlist.'
                : 'Saved concerts whose date has already passed will appear here automatically.'}
            </p>
            <Link
              to="/home"
              className="inline-block px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
            >
              Explore Concerts
            </Link>
          </section>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleEvents.map((concert) => (
              <ConcertCard key={concert.id} concert={concert} />
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}