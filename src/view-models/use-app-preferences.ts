import { useEffect, useRef, useState } from 'react';

import { defaultPreferences, type AppPreferences } from '../app-preferences';
import { loadAppPreferences, saveAppPreferences } from '../workout-storage';

export function useAppPreferences() {
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    void loadAppPreferences().then((stored) => {
      if (!active) return;
      setPreferences(stored);
      setReady(true);
    }).catch(() => {
      if (active) setError('Couldn’t load your preferences.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [attempt]);

  function retry() {
    setLoading(true);
    setError('');
    setAttempt((count) => count + 1);
  }

  async function change(patch: Partial<AppPreferences>) {
    if (!ready || pending.current) return false;
    pending.current = true;
    setSaving(true);
    setError('');
    const next = { ...preferences, ...patch };
    try {
      await saveAppPreferences(next);
      setPreferences(next);
      return true;
    } catch {
      setError('Couldn’t save your preference. Try again.');
      return false;
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return { preferences, ready, loading, saving, error, retry, change };
}
