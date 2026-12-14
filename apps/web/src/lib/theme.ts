import { create } from 'zustand';

// Light / Dark / Auto (follow the device). The choice is remembered on this
// device. <html> always carries data-theme="light" or "dark", and index.css
// switches every colour from that one attribute. One shared store, so every
// switch on screen (desktop corner, phone header, login page) stays in sync.

export type ThemeChoice = 'light' | 'dark' | 'system';
const KEY = 'ims.theme';

function readThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme(choice: ThemeChoice) {
  const dark = choice === 'dark' || (choice === 'system' && media().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

interface ThemeState {
  choice: ThemeChoice;
  setChoice: (c: ThemeChoice) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  choice: readThemeChoice(),
  setChoice: (choice) => {
    try {
      if (choice === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, choice);
    } catch {
      /* private mode: works for this visit only */
    }
    applyTheme(choice);
    set({ choice });
  },
}));

export const useTheme = () => [useThemeStore((s) => s.choice), useThemeStore((s) => s.setChoice)] as const;

/** Call once at start-up: applies the saved choice and follows the device while on "Auto". */
export function initTheme() {
  applyTheme(useThemeStore.getState().choice);
  media().addEventListener('change', () => {
    if (useThemeStore.getState().choice === 'system') applyTheme('system');
  });
}
