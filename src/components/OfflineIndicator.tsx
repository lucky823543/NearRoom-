import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC<{
  onOpenOfflineVault?: () => void;
  bottomOffset?: boolean;
}> = ({onOpenOfflineVault, bottomOffset = false}) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className={`fixed left-4 z-50 flex items-center gap-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950 px-4 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-100 shadow-lg ${
        bottomOffset ? 'bottom-20' : 'bottom-4'
      }`}
    >
      <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
      <span>Offline Mode — Viewing cached rooms &amp; lease documents.</span>
      {onOpenOfflineVault && (
        <button
          type="button"
          onClick={onOpenOfflineVault}
          className="underline font-semibold text-amber-950 dark:text-amber-200 whitespace-nowrap"
        >
          Open Vault
        </button>
      )}
    </div>
  );
};
