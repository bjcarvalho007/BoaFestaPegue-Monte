import { useEffect, useState } from 'react';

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

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<{ isIOS: boolean; isMobileOrTablet: boolean }>(() =>
    detectMobileOrTablet()
  );

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const updateDevice = () => {
      setDeviceInfo(detectMobileOrTablet());
    };
    updateDevice();

    const pointerQuery = window.matchMedia('(pointer: coarse)');
    pointerQuery.addEventListener?.('change', updateDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      pointerQuery.removeEventListener?.('change', updateDevice);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS: deviceInfo.isIOS,
    isMobileOrTablet: deviceInfo.isMobileOrTablet,
    install,
  };
}
