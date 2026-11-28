import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

type ThemePreference = 'system' | 'light' | 'dark';
const storageKey = 'jl-theme';
const options = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
] as const;

function parsePreference(value: string | null): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}

function readPreference(): ThemePreference {
  try {
    return parsePreference(localStorage.getItem(storageKey));
  } catch {
    return 'system';
  }
}

function subscribeToSystemTheme(callback: () => void) {
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

function systemIsDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeControl() {
  const [preference, setPreference] = useState<ThemePreference>(readPreference);
  const systemDark = useSyncExternalStore(subscribeToSystemTheme, systemIsDark, () => false);
  const resolved = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }, [resolved]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null)
        setPreference(parsePreference(event.newValue));
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  function chooseTheme(value: ThemePreference) {
    setPreference(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      // The selected theme still works for this visit when storage is blocked.
    }
  }

  return (
    <fieldset className="theme-control">
      <legend className="sr-only">Appearance</legend>
      {options.map(({ value, label, Icon }) => (
        <label key={value} className="theme-option" title={`${label} theme`}>
          <input
            className="theme-input"
            type="radio"
            name="appearance"
            value={value}
            checked={preference === value}
            onChange={() => chooseTheme(value)}
          />
          <Icon size={16} aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
