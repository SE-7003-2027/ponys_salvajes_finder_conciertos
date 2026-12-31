import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Home } from './pages/Home';
import { Artist } from './pages/Artist';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { SpotifyCallback } from './pages/SpotifyCallback';
import { Wishlist } from './pages/Wishlist';
import { WishlistProvider } from './hooks/useWishlist';

export function App() {
  return (
    <BrowserRouter>
      <WishlistProvider>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/home" element={<Home />} />
          <Route path="/artist/:id" element={<Artist />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/login" element={<Login />} />
          <Route path="/spotify/callback" element={<SpotifyCallback />} />
        </Routes>
      </WishlistProvider>
    </BrowserRouter>
  );
}

export default App;