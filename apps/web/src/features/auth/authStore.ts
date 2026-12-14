import { create } from 'zustand';
import type { AuthResponse, AuthShop, AuthUser } from '@ims/shared';

// The access token lives ONLY in memory (this store), never in localStorage.
// On page reload it is gone, and we get a new one using the httpOnly refresh cookie.

type Status = 'loading' | 'authenticated' | 'guest';

interface AuthState {
  status: Status;
  accessToken: string | null;
  user: AuthUser | null;
  shop: AuthShop | null;
  setSession: (s: AuthResponse) => void;
  clear: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  status: 'loading',
  accessToken: null,
  user: null,
  shop: null,
  setSession: (s) =>
    set({ status: 'authenticated', accessToken: s.accessToken, user: s.user, shop: s.shop }),
  clear: () => set({ status: 'guest', accessToken: null, user: null, shop: null }),
}));
