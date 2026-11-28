'use client';

import { useEffect, useState } from 'react';
import { getManifest, loadManifest, type EngineManifest } from './manifest';

export function useManifest(): { manifest: EngineManifest | null; error: string | null } {
  const [manifest, setManifest] = useState<EngineManifest | null>(getManifest());
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (manifest) return;
    loadManifest().then(setManifest, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, [manifest]);
  return { manifest, error };
}
