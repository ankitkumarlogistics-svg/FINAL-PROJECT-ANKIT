import React, { useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-4 left-3 right-3 sm:left-4 sm:right-auto z-40 flex items-center gap-2 rounded-xl bg-amber-900 text-amber-50 border border-amber-700 px-3.5 py-2.5 text-xs font-semibold shadow-lg no-print"
    >
      <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
      <span>Offline Mode — Cached data active. Changes sync automatically when reconnected.</span>
    </div>
  );
};
