import { useCallback, useEffect, useRef, useState } from 'react';
import AmbientSynthPlayer from './components/AmbientSynthPlayer';
import AdminDashboard from './components/AdminDashboard';
import BubbleCanvas from './components/BubbleCanvas';
import PortfolioView from './components/PortfolioView';
import PrintResume from './components/PrintResume';
import { DEFAULT_CV_URL, DEFAULT_PORTFOLIO_DATA } from './data/defaultPortfolio';
import type { PortfolioData, UploadedFileItem } from './types/portfolio';
import {
  broadcastPortfolioUpdate,
  hasPendingSync,
  isJsonResponse,
  loadSavedFiles,
  loadSavedPortfolio,
  markPendingSync,
  savePortfolioLocally,
  SYNC_CHANNEL_NAME,
  type SyncChannelMessage,
} from './utils/storage';

type ActiveMode = 'portfolio' | 'admin';

export default function App() {
  const [mode, setMode] = useState<ActiveMode>(() => {
    if (
      typeof window !== 'undefined' &&
      (window.location.hash === '#admin' || window.location.search.includes('admin'))
    ) {
      return 'admin';
    }
    return 'portfolio';
  });

  const [portfolioData, setPortfolioData] = useState<PortfolioData>(() => {
    try {
      const cached = localStorage.getItem('cached_portfolio_data');
      if (cached) {
        const parsed = JSON.parse(cached) as PortfolioData;
        if (parsed && parsed.profile) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage error
    }
    return DEFAULT_PORTFOLIO_DATA;
  });

  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileItem[]>([]);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [storageMode, setStorageMode] = useState<'cloud' | 'file' | 'ephemeral' | null>(null);
  const modeRef = useRef<ActiveMode>(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const profileName = portfolioData.profile.name?.trim() || 'SAVITHA S';
    const profileTitle = portfolioData.profile.title?.trim();
    const fullTitle = profileTitle ? `${profileName} | ${profileTitle}` : profileName;
    document.title = fullTitle;

    const description =
      portfolioData.profile.bio?.trim() ||
      portfolioData.profile.heroSubtitle?.trim() ||
      `Portfolio of ${profileName}`;

    const setMetaContent = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };
    setMetaContent('meta[name="description"]', description);
    setMetaContent('meta[property="og:title"]', fullTitle);
    setMetaContent('meta[property="og:description"]', description);
  }, [portfolioData]);

  const handleUpdatePortfolio = useCallback((next: PortfolioData) => {
    const stamped: PortfolioData = {
      ...next,
      updatedAt: next.updatedAt || new Date().toISOString(),
    };
    setPortfolioData(stamped);
    void savePortfolioLocally(stamped, true);
    broadcastPortfolioUpdate(stamped);
  }, []);

  const refreshData = useCallback(async () => {
    const savedLocal = await loadSavedPortfolio();
    const pendingSync = await hasPendingSync();
    if (savedLocal) {
      setPortfolioData(savedLocal);
    }

    try {
      const res = await fetch(`/api/portfolio?_t=${Date.now()}`, { cache: 'no-store' });
      const modeHeader = res.headers.get('X-Storage-Mode');
      if (modeHeader === 'cloud' || modeHeader === 'file' || modeHeader === 'ephemeral') {
        setStorageMode(modeHeader);
      }

      if (isJsonResponse(res)) {
        const serverData = (await res.json()) as PortfolioData;
        if (serverData && serverData.profile) {
          const localTime = savedLocal?.updatedAt ? Date.parse(savedLocal.updatedAt) : 0;
          const serverTime = serverData.updatedAt ? Date.parse(serverData.updatedAt) : 0;

          // Push newer/unsynced local edits when admin session is actively unlocked on this device
          if (adminToken && savedLocal && (pendingSync || (localTime > serverTime && localTime > 0))) {
            try {
              const pushRes = await fetch('/api/portfolio', {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${adminToken}`,
                },
                body: JSON.stringify(savedLocal),
              });
              if (pushRes.ok) {
                await markPendingSync(false);
              }
            } catch {
              // Keep pendingSync flag so edits are preserved locally
            }
            return;
          }

          // Never wipe unsynced local edits with older server data before they reach cloud
          if (pendingSync && savedLocal && localTime >= serverTime) {
            return;
          }

          const mergedGallery = Array.isArray(serverData.gallery)
            ? serverData.gallery
            : savedLocal?.gallery || [];
          const merged: PortfolioData = {
            ...serverData,
            gallery: mergedGallery,
          };
          setPortfolioData(merged);
          await savePortfolioLocally(merged, true);
          await markPendingSync(false);
        }
      } else if (res.status === 204 && savedLocal && adminToken) {
        try {
          const pushRes = await fetch('/api/portfolio', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
            },
            body: JSON.stringify(savedLocal),
          });
          if (pushRes.ok) {
            await markPendingSync(false);
          }
        } catch {
          // Keep pendingSync flag
        }
      }
    } catch {
      // Running offline or local fallback: keep IndexedDB/localStorage data
    }
  }, [adminToken]);

  const refreshUploads = useCallback(async () => {
    const localFiles = await loadSavedFiles();
    const merged: UploadedFileItem[] = [...localFiles];

    try {
      const res = await fetch(`/api/downloads?_t=${Date.now()}`, { cache: 'no-store' });
      if (isJsonResponse(res)) {
        const list = (await res.json()) as UploadedFileItem[];
        for (const item of list) {
          if (!merged.some((existing) => existing.filename === item.filename)) {
            merged.push(item);
          }
        }
      }
    } catch {
      // Ignore fetch failure on static host
    }

    if (!merged.some((item) => item.filename.toLowerCase().endsWith('.pdf'))) {
      merged.push({
        filename: 'Resume_Savitha_S.pdf',
        size: 72861,
        uploadedAt: new Date().toISOString(),
        url: DEFAULT_CV_URL,
      });
    }

    setUploadedFiles(merged);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.removeItem('admin_token');
      localStorage.removeItem('admin_token');
    } catch {
      // Ignore storage cleanup error
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const syncParam = params.get('sync') || params.get('data');
      if (syncParam) {
        const parsed = JSON.parse(decodeURIComponent(atob(syncParam))) as Partial<PortfolioData>;
        if (parsed && parsed.profile) {
          const synced: PortfolioData = {
            ...DEFAULT_PORTFOLIO_DATA,
            ...parsed,
            profile: { ...DEFAULT_PORTFOLIO_DATA.profile, ...parsed.profile },
            updatedAt: new Date().toISOString(),
          };
          handleUpdatePortfolio(synced);
          window.history.replaceState(null, '', window.location.pathname + window.location.hash);
        }
      }
    } catch {
      // Ignore malformed sync param
    }

    void refreshData();
    void refreshUploads();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && modeRef.current !== 'admin') {
        void refreshData();
        void refreshUploads();
      }
    };
    const onFocus = () => {
      if (modeRef.current !== 'admin') {
        void refreshData();
      }
    };
    const onFilesUpdated = () => {
      void refreshUploads();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.altKey && e.key.toLowerCase() === 'a') || (e.ctrlKey && e.shiftKey && e.key === 'A')) {
        e.preventDefault();
        setMode((prev) => (prev === 'portfolio' ? 'admin' : 'portfolio'));
      }
    };

    let syncChannel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        syncChannel.onmessage = (event: MessageEvent<SyncChannelMessage>) => {
          const msg = event.data;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'portfolio-updated' && msg.data?.profile && modeRef.current !== 'admin') {
            setPortfolioData(msg.data);
            void savePortfolioLocally(msg.data, true);
          } else if (msg.type === 'files-updated') {
            void refreshUploads();
          }
        };
      }
    } catch {
      // Ignore BroadcastChannel unavailability
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'cached_portfolio_data' && e.newValue && modeRef.current !== 'admin') {
        try {
          const parsed = JSON.parse(e.newValue) as PortfolioData;
          if (parsed && parsed.profile) {
            setPortfolioData(parsed);
          }
        } catch {
          // Ignore malformed storage payload
        }
      } else if (e.key === 'user_custom_cv') {
        void refreshUploads();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onStorage);
    window.addEventListener('portfolio-files-updated', onFilesUpdated);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      syncChannel?.close();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('portfolio-files-updated', onFilesUpdated);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleUpdatePortfolio, refreshData, refreshUploads]);

  const handleBackToPortfolio = () => {
    setMode('portfolio');
    modeRef.current = 'portfolio';
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    void refreshData();
    void refreshUploads();
  };

  return (
    <div className="relative min-h-screen text-slate-200">
      <div className="print:hidden">
        <BubbleCanvas />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-1/4 left-1/4 -z-10 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-600/10 blur-[120px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed right-1/4 bottom-1/3 -z-10 h-[480px] w-[480px] translate-x-1/2 translate-y-1/2 rounded-full bg-indigo-600/10 blur-[140px]"
        />
      </div>

      <PrintResume data={portfolioData} />

      <div className="print:hidden">
        {mode === 'portfolio' ? (
          <PortfolioView
            data={portfolioData}
            uploadedFiles={uploadedFiles}
            onTriggerPrint={() => window.print()}
            onNavigateToAdmin={() => setMode('admin')}
          />
        ) : (
          <AdminDashboard
            data={portfolioData}
            uploadedFiles={uploadedFiles}
            token={adminToken}
            storageMode={storageMode}
            onTokenChange={setAdminToken}
            onStorageModeChange={setStorageMode}
            onBackToPortfolio={handleBackToPortfolio}
            onRefreshUploads={refreshUploads}
            onUpdateDataLocally={handleUpdatePortfolio}
          />
        )}
      </div>

      <AmbientSynthPlayer />
    </div>
  );
}
