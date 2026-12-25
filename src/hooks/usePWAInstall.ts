import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function detectInAppBrowser(userAgent: string): {
  isInApp: boolean;
  appName: string | null;
} {
  const ua = userAgent.toLowerCase();
  if (ua.includes('line/')) {
    return { isInApp: true, appName: 'LINE' };
  }
  if (ua.includes('instagram')) {
    return { isInApp: true, appName: 'Instagram' };
  }
  if (ua.includes('fban') || ua.includes('fbav') || ua.includes('messenger')) {
    return { isInApp: true, appName: 'Facebook / Messenger' };
  }
  if (ua.includes('twitter') || ua.includes('x-client')) {
    return { isInApp: true, appName: 'X（旧Twitter）' };
  }
  if (ua.includes('yjapp') || ua.includes('ybrowser')) {
    return { isInApp: true, appName: 'Yahoo!アプリ' };
  }
  if (ua.includes('; wv)') || ua.includes('gsa/')) {
    return { isInApp: true, appName: 'アプリ内ブラウザ' };
  }
  return { isInApp: false, appName: null };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [inAppBrowserName, setInAppBrowserName] = useState<string | null>(null);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent;
    setIsIOS(/iphone|ipad|ipod/i.test(ua));

    const inApp = detectInAppBrowser(ua);
    setIsInAppBrowser(inApp.isInApp);
    setInAppBrowserName(inApp.appName);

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
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isInAppBrowser,
    inAppBrowserName,
    install,
  };
}
