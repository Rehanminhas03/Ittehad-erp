import { createSlice, nanoid, type PayloadAction } from '@reduxjs/toolkit';
import { sessionCleared } from '@/features/auth/authSlice';

export interface Toast {
  id: string;
  kind: 'success' | 'error' | 'info';
  message: string;
}

export interface UiState {
  /** Desktop: sidebar expanded or collapsed. */
  sidebarOpen: boolean;
  /** Phones / tablets: the navigation drawer slid over the page. */
  mobileNavOpen: boolean;
  toasts: Toast[];
  /** The dealership picked in the menu by someone who reaches all of them (null: all dealerships). */
  dealershipId: number | null;
}

const SCOPE_KEY = 'dms.scope.dealership';
const readScope = (): number | null => {
  try {
    const v = Number(sessionStorage.getItem(SCOPE_KEY));
    return Number.isInteger(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
};

const initialState: UiState = { sidebarOpen: true, mobileNavOpen: false, toasts: [], dealershipId: readScope() };

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toggleSidebar(state) {
      state.sidebarOpen = !state.sidebarOpen;
    },
    setMobileNavOpen(state, action: PayloadAction<boolean>) {
      state.mobileNavOpen = action.payload;
    },
    setScopeDealership(state, action: PayloadAction<number | null>) {
      state.dealershipId = action.payload;
      try {
        if (action.payload) sessionStorage.setItem(SCOPE_KEY, String(action.payload));
        else sessionStorage.removeItem(SCOPE_KEY);
      } catch {
        /* private window: the choice just is not remembered */
      }
    },
    toastShown: {
      reducer(state, action: PayloadAction<Toast>) {
        state.toasts.push(action.payload);
      },
      prepare(kind: Toast['kind'], message: string) {
        return { payload: { id: nanoid(), kind, message } };
      },
    },
    toastDismissed(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
  },
  // Signing out: the next sign-in starts on All dealerships.
  extraReducers: (builder) => {
    builder.addCase(sessionCleared, (state) => {
      state.dealershipId = null;
      try {
        sessionStorage.removeItem(SCOPE_KEY);
      } catch {
        /* nothing to clear */
      }
    });
  },
});

export const { toggleSidebar, setMobileNavOpen, setScopeDealership, toastShown, toastDismissed } = uiSlice.actions;
export default uiSlice.reducer;
