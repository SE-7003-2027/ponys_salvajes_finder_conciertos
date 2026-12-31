import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../services/http';
import {
  getSavedEvents,
  removeEventFromWishlist,
  saveEventToWishlist,
} from '../services/wishlist-service';
import type { Concert } from '../types/concert';

interface WishlistContextValue {
  upcoming: Concert[];
  past: Concert[];
  loading: boolean;
  error: string | null;
  isSaved: (eventId: string) => boolean;
  isPending: (eventId: string) => boolean;
  toggleSaved: (concert: Concert) => Promise<void>;
  refreshWishlist: () => Promise<void>;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [upcoming, setUpcoming] = useState<Concert[]>([]);
  const [past, setPast] = useState<Concert[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());

  const location = useLocation();
  const navigate = useNavigate();

  const savedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const event of upcoming) ids.add(event.id);
    for (const event of past) ids.add(event.id);
    return ids;
  }, [upcoming, past]);

  const refreshWishlist = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      setUpcoming([]);
      setPast([]);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await getSavedEvents();
      setUpcoming(data.upcoming);
      setPast(data.past);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUpcoming([]);
        setPast([]);
        setError(null);
        return;
      }
      const message = err instanceof Error ? err.message : 'Could not load saved events';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshWishlist();
  }, [location.pathname, refreshWishlist]);

  const isSaved = useCallback((eventId: string) => savedIds.has(eventId), [savedIds]);

  const isPending = useCallback((eventId: string) => pendingIds.has(eventId), [pendingIds]);

  const toggleSaved = useCallback(
    async (concert: Concert) => {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }

      if (pendingIds.has(concert.id)) return;

      setPendingIds((prev) => new Set(prev).add(concert.id));
      setError(null);

      try {
        if (savedIds.has(concert.id)) {
          await removeEventFromWishlist(concert.id);
        } else {
          await saveEventToWishlist(concert);
        }
        await refreshWishlist();
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setUpcoming([]);
          setPast([]);
          navigate('/login');
          return;
        }
        const message = err instanceof Error ? err.message : 'Could not update wishlist';
        setError(message);
      } finally {
        setPendingIds((prev) => {
          const next = new Set(prev);
          next.delete(concert.id);
          return next;
        });
      }
    },
    [navigate, pendingIds, refreshWishlist, savedIds]
  );

  const value = useMemo(
    () => ({
      upcoming,
      past,
      loading,
      error,
      isSaved,
      isPending,
      toggleSaved,
      refreshWishlist,
    }),
    [upcoming, past, loading, error, isSaved, isPending, toggleSaved, refreshWishlist]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist(): WishlistContextValue {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error('useWishlist must be used within a WishlistProvider');
  }
  return context;
}