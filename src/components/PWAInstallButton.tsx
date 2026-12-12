import React, { useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'drawer' | 'login';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Never show install prompt when already running inside the installed mobile/desktop app
  if (isInstalled) {
    return null;
  }

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuideModal(true);
      }
      return;
    }
    setShowGuideModal(true);
  };

  const handleCopyLink = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShareLink = async () => {
    if (!appUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Yokohama Logistics Mobile App',
          text: 'Open and install the Yokohama Logistics & Freight Manager mobile app:',
          url: appUrl,
        });
        return;
      } catch {
        // user cancelled or unavailable -> fallback to copy
      }
    }
    await handleCopyLink();
  };

  return (
    <>
      {variant === 'header' && (
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-xs font-semibold text-white bg-slate-900 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          title={
            isInstallable
              ? 'Install Mobile App'
              : isIOS
              ? 'Install App on iPhone / iPad'
              : 'Install Mobile App on Android or iPhone'
          }
        >
          <Smartphone className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span className="hidden md:inline">
            {isInstallable ? 'Install App' : 'Mobile App'}
          </span>
          <span className="md:hidden text-[11px]">App</span>
        </button>
      )}

      {variant === 'drawer' && (
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 text-sm bg-slate-900 text-white hover:bg-slate-800 rounded-xl font-bold transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-4 h-4 text-sky-300 shrink-0" />
            <span>{isInstallable ? 'Install Mobile App' : 'Install on Phone (Android / iOS)'}</span>
          </div>
          <Download className="w-4 h-4 text-sky-300 shrink-0" />
        </button>
      )}

      {variant === 'login' && (
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="w-full min-h-[44px] py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-2"
        >
          <Smartphone className="w-4 h-4 text-sky-700 shrink-0" />
          <span>
            {isInstallable
              ? 'Install Yokohama Mobile App'
              : 'Install on Android / iPhone Home Screen'}
          </span>
        </button>
      )}

      {showGuideModal && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-md bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden">
            {/* Mobile Drag Handle */}
            <div className="sm:hidden flex justify-center pt-3 pb-1">
              <div className="w-10 h-1.5 bg-slate-300 rounded-full" />
            </div>

            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/pwa-192x192.png"
                  alt="Yokohama Mobile App Icon"
                  className="w-10 h-10 rounded-xl border border-slate-200 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    Install Yokohama Mobile App
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    Live Cloud Sync · Works on Android &amp; iPhone
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-xl"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await install();
                    if (ok) setShowGuideModal(false);
                  }}
                  className="w-full min-h-[48px] bg-sky-700 hover:bg-sky-800 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Install App Now (1 Tap)</span>
                </button>
              )}

              {isIOS ? (
                <div className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 space-y-2">
                  <div className="font-bold text-sky-950 flex items-center gap-1.5">
                    <Share className="w-4 h-4 text-sky-700" />
                    <span>Install on iPhone / iPad (Safari)</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-700 leading-relaxed">
                    <li>
                      Open this link in <strong>Safari</strong> on your iPhone.
                    </li>
                    <li>
                      Tap the <strong>Share</strong> icon in the bottom Safari bar.
                    </li>
                    <li>
                      Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="font-bold text-emerald-950">
                      Android Phone (Google Chrome)
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-emerald-900 leading-relaxed">
                      <li>Open the app link in <strong>Chrome</strong> on your Android phone.</li>
                      <li>Tap the <strong>3-dot menu (⋮)</strong> in the top-right corner.</li>
                      <li>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li>
                    </ol>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="font-bold text-slate-900">
                      iPhone / iPad (Safari)
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-slate-700 leading-relaxed">
                      <li>Open the app link in <strong>Safari</strong>.</li>
                      <li>Tap <strong>Share (↑)</strong> → <strong>Add to Home Screen</strong>.</li>
                    </ol>
                  </div>
                </div>
              )}

              {appUrl && (
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Mobile App Link (Same Live Database &amp; Login ID)
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={appUrl}
                      className="flex-1 min-h-[44px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl text-slate-700"
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="min-h-[44px] px-3.5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleShareLink}
                      className="min-h-[44px] px-3 py-2 text-xs font-bold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      title="Share Mobile App Link"
                    >
                      <Share className="w-3.5 h-3.5" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="w-full min-h-[44px] rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
