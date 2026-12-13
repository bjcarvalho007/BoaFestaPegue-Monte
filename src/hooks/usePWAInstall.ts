import { useEffect, useState } from 'react';
import { PWA_INSTALLED_STORAGE_KEY } from '../utils/pwaBranding';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function detectMobileOrTablet(): { isIOS: boolean; isMobileOrTablet: boolean } {
  if (typeof window === 'undefined') {
    return { isIOS: false, isMobileOrTablet: false };
  }
  const userAgent = window.navigator.userAgent.toLowerCase();
  const hasTouch = (window.navigator.maxTouchPoints || 0) > 0;
  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const isIOSDevice =
    /iphone|ipad|ipod/.test(userAgent) || (/macintosh/.test(userAgent) && hasTouch);
  const isMobileOrTabletDevice =
    isIOSDevice ||
    /android|webos|blackberry|iemobile|opera mini|tablet|playbook|silk/.test(userAgent) ||
    isCoarsePointer;

  return {
    isIOS: isIOSDevice,
    isMobileOrTablet: isMobileOrTabletDevice,
  };
}

function readPersistedInstalledFlag(): boolean {
  try {
    return localStorage.getItem(PWA_INSTALLED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writePersistedInstalledFlag(installed: boolean): void {
  try {
    if (installed) {
      localStorage.setItem(PWA_INSTALLED_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(PWA_INSTALLED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => readPersistedInstalledFlag());
  const [hasSwUpdate, setHasSwUpdate] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<{ isIOS: boolean; isMobileOrTablet: boolean }>(() =>
    detectMobileOrTablet()
  );

  useEffect(() => {
    const standaloneNow =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standaloneNow);
    if (standaloneNow) {
      writePersistedInstalledFlag(true);
      setIsInstalled(true);
    }

    const updateDevice = () => {
      setDeviceInfo(detectMobileOrTablet());
    };
    updateDevice();

    const pointerQuery = window.matchMedia('(pointer: coarse)');
    pointerQuery.addEventListener?.('change', updateDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!standaloneNow) {
        writePersistedInstalledFlag(false);
        setIsInstalled(false);
      }
    };

    const handleAppInstalled = () => {
      writePersistedInstalledFlag(true);
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    let cleanupSw = () => {};
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg) return;
          if (reg.waiting) {
            setHasSwUpdate(true);
          }
          const handleUpdateFound = () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setHasSwUpdate(true);
              }
            });
          };
          reg.addEventListener('updatefound', handleUpdateFound);
          cleanupSw = () => {
            reg.removeEventListener('updatefound', handleUpdateFound);
          };
        })
        .catch(() => {
          // Ignore SW registration lookup failures
        });
    }

    return () => {
      pointerQuery.removeEventListener?.('change', updateDevice);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      cleanupSw();
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      writePersistedInstalledFlag(true);
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isStandalone,
    isIOS: deviceInfo.isIOS,
    isMobileOrTablet: deviceInfo.isMobileOrTablet,
    hasSwUpdate,
    install,
  };
}
