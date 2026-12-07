import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Inbox,
  KeyRound,
  LockKeyhole,
  LogOut,
  Mail,
  Music,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { DEFAULT_AVATAR_URL } from '../data/defaultPortfolio';
import type {
  ContactFieldItem,
  ContactSubmission,
  EducationItem,
  ExperienceItem,
  PortfolioData,
  ProjectItem,
  SkillItem,
  UploadedFileItem,
} from '../types/portfolio';
import {
  getNormalizedCustomFields,
  getNormalizedEmails,
  getNormalizedPhones,
  promoteContactToPrimary,
  syncProfileContacts,
} from '../utils/contacts';
import { compressImageFile, isImageFile, readFileAsDataUrl } from '../utils/media';
import {
  broadcastFilesUpdate,
  deleteSubmissionLocally,
  isJsonResponse,
  loadSavedSubmissions,
  markPendingSync,
  removeFileLocally,
  saveFileLocally,
  savePortfolioLocally,
} from '../utils/storage';

function serializePortfolioContent(d: PortfolioData): string {
  return JSON.stringify({ ...d, updatedAt: undefined });
}

interface AdminDashboardProps {
  data: PortfolioData;
  uploadedFiles: UploadedFileItem[];
  token: string | null;
  storageMode: 'cloud' | 'file' | 'ephemeral' | null;
  onTokenChange: (nextToken: string | null) => void;
  onStorageModeChange: (nextMode: 'cloud' | 'file' | 'ephemeral') => void;
  onBackToPortfolio: () => void;
  onRefreshUploads: () => Promise<void>;
  onUpdateDataLocally: (next: PortfolioData) => void;
}

type AdminSection = 'profile' | 'experience' | 'projects' | 'skills' | 'education' | 'gallery' | 'inbox';

export default function AdminDashboard({
  data,
  uploadedFiles,
  token,
  storageMode,
  onTokenChange,
  onStorageModeChange,
  onBackToPortfolio,
  onRefreshUploads,
  onUpdateDataLocally,
}: AdminDashboardProps) {
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [authView, setAuthView] = useState<'login' | 'forgot' | 'setup'>('login');
  const [hasRecoveryKey, setHasRecoveryKey] = useState<boolean>(false);
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [generatedRecoveryKey, setGeneratedRecoveryKey] = useState<string | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [securityNewPassword, setSecurityNewPassword] = useState('');
  const [securityConfirmPassword, setSecurityConfirmPassword] = useState('');
  const [securityRecoveryInput, setSecurityRecoveryInput] = useState('');
  const [securitySaving, setSecuritySaving] = useState(false);
  const [securityError, setSecurityError] = useState('');

  const [section, setSection] = useState<AdminSection>('profile');
  const [draft, setDraft] = useState<PortfolioData>(data);
  const [submissions, setSubmissions] = useState<ContactSubmission[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('saved');
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    type: 'success' | 'error';
  } | null>(null);
  const [syncUrl, setSyncUrl] = useState<string | null>(null);
  const [syncQrUrl, setSyncQrUrl] = useState<string | null>(null);
  const [copiedSync, setCopiedSync] = useState(false);
  const lastSavedJsonRef = useRef<string>(serializePortfolioContent(data));
  const latestDraftRef = useRef<PortfolioData>(data);
  const autoSaveTimerRef = useRef<number | null>(null);
  const tokenRef = useRef<string | null>(token);
  const storageModeRef = useRef<'cloud' | 'file' | 'ephemeral' | null>(storageMode);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    storageModeRef.current = storageMode;
  }, [storageMode]);

  useEffect(() => {
    latestDraftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    const incoming = serializePortfolioContent(data);
    const localDirty = serializePortfolioContent(latestDraftRef.current) !== lastSavedJsonRef.current;
    if (incoming !== lastSavedJsonRef.current && !localDirty && autoSaveState !== 'saving') {
      lastSavedJsonRef.current = incoming;
      setDraft(data);
    }
  }, [data, autoSaveState]);

  const notifyTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setStatusMessage({ text: msg, type });
    if (notifyTimerRef.current !== null) {
      window.clearTimeout(notifyTimerRef.current);
    }
    notifyTimerRef.current = window.setTimeout(() => setStatusMessage(null), 5000);
  }, []);

  const fetchSubmissions = useCallback(async (authToken: string) => {
    setLoadingInbox(true);
    try {
      const localList = await loadSavedSubmissions();
      let merged = [...localList];
      try {
        const res = await fetch('/api/admin/submissions', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (isJsonResponse(res)) {
          const serverList = (await res.json()) as ContactSubmission[];
          for (const item of serverList) {
            if (!merged.some((m) => m.id === item.id)) {
              merged.push(item);
            }
          }
        }
      } catch {
        // Static Vercel host: rely on local IndexedDB submissions
      }
      merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setSubmissions(merged);
    } finally {
      setLoadingInbox(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      void fetchSubmissions(token);
    }
  }, [token, fetchSubmissions]);

  useEffect(() => {
    let active = true;
    void fetch(`/api/admin/status?_t=${Date.now()}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!active || !isJsonResponse(res)) return;
        const json = (await res.json()) as {
          needsInitialSetup?: boolean;
          hasRecoveryKey?: boolean;
          storageMode?: 'cloud' | 'file' | 'ephemeral';
        };
        if (json.storageMode) {
          onStorageModeChange(json.storageMode);
        }
        setHasRecoveryKey(Boolean(json.hasRecoveryKey));
        if (json.needsInitialSetup && !tokenRef.current) {
          setAuthView('setup');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, onStorageModeChange]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (isJsonResponse(res)) {
        const json = (await res.json()) as {
          token: string;
          storageMode?: 'cloud' | 'file' | 'ephemeral';
        };
        if (json.storageMode) {
          onStorageModeChange(json.storageMode);
        }
        onTokenChange(json.token);
        setPassword('');
        return;
      }
      if (res.status === 401) {
        setLoginError('Invalid passcode. Please check and try again, or use Forgot password.');
        return;
      }
      if (res.status === 429) {
        setLoginError('Too many failed attempts. Please wait 15 minutes and try again.');
        return;
      }
      if (res.status === 404) {
        setLoginError('Admin API route not found (404). Ensure the api/ folder is deployed.');
        return;
      }
      setLoginError('Authentication service is unavailable.');
    } catch {
      setLoginError('Unable to reach authentication server.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleSetupInitialPassword = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (newPasswordInput.trim().length < 6) {
      setLoginError('Password must be at least 6 characters long.');
      return;
    }
    if (newPasswordInput.trim() !== confirmPasswordInput.trim()) {
      setLoginError('Passwords do not match.');
      return;
    }
    if (recoveryKeyInput.trim() && recoveryKeyInput.trim().length < 6) {
      setLoginError('Custom Recovery Key must be at least 6 characters (or leave blank to auto-generate).');
      return;
    }
    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: newPasswordInput.trim(),
          recoveryKey: recoveryKeyInput.trim() || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        token?: string;
        recoveryKey?: string;
        storageMode?: 'cloud' | 'file' | 'ephemeral';
        error?: string;
      };
      if (res.ok && json.token) {
        if (json.storageMode) {
          onStorageModeChange(json.storageMode);
        }
        if (json.recoveryKey) {
          setGeneratedRecoveryKey(json.recoveryKey);
        }
        setHasRecoveryKey(true);
        setNewPasswordInput('');
        setConfirmPasswordInput('');
        setRecoveryKeyInput('');
        onTokenChange(json.token);
        notify('Admin password created! Save your Recovery Key shown below.', 'success');
        return;
      }
      setLoginError(json.error || 'Unable to set initial password.');
    } catch {
      setLoginError('Unable to reach authentication server.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!recoveryKeyInput.trim()) {
      setLoginError('Please enter your Recovery Key.');
      return;
    }
    if (newPasswordInput.trim().length < 6) {
      setLoginError('New password must be at least 6 characters long.');
      return;
    }
    if (newPasswordInput.trim() !== confirmPasswordInput.trim()) {
      setLoginError('New passwords do not match.');
      return;
    }
    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recoveryKey: recoveryKeyInput.trim(),
          newPassword: newPasswordInput.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        token?: string;
        storageMode?: 'cloud' | 'file' | 'ephemeral';
        error?: string;
      };
      if (res.ok && json.token) {
        if (json.storageMode) {
          onStorageModeChange(json.storageMode);
        }
        setRecoveryKeyInput('');
        setNewPasswordInput('');
        setConfirmPasswordInput('');
        setAuthView('login');
        onTokenChange(json.token);
        notify('New password saved and Admin unlocked!', 'success');
        return;
      }
      if (res.status === 404) {
        setLoginError('Admin API route not found (404). Ensure the api/ folder is deployed.');
        return;
      }
      setLoginError(json.error || 'Unable to reset password.');
    } catch {
      setLoginError('Unable to reach authentication server.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setSecurityError('');
    if (!tokenRef.current) return;
    if (!currentPasswordInput.trim()) {
      setSecurityError('Enter your current password.');
      return;
    }
    if (securityNewPassword.trim().length < 6) {
      setSecurityError('New password must be at least 6 characters.');
      return;
    }
    if (securityNewPassword.trim() !== securityConfirmPassword.trim()) {
      setSecurityError('New passwords do not match.');
      return;
    }
    setSecuritySaving(true);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({
          currentPassword: currentPasswordInput.trim(),
          newPassword: securityNewPassword.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSecurityError(json.error || 'Failed to update password.');
        return;
      }
      setCurrentPasswordInput('');
      setSecurityNewPassword('');
      setSecurityConfirmPassword('');
      notify('Admin password updated and saved!', 'success');
    } catch {
      setSecurityError('Unable to reach server.');
    } finally {
      setSecuritySaving(false);
    }
  };

  const handleSaveRecoveryKey = async (customKey?: string) => {
    setSecurityError('');
    if (!tokenRef.current) return;
    let keyToSave = (customKey ?? securityRecoveryInput).trim();
    if (!keyToSave) {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
      keyToSave = `REC-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
    }
    if (keyToSave.length < 6) {
      setSecurityError('Recovery Key must be at least 6 characters.');
      return;
    }
    setSecuritySaving(true);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({ newRecoveryKey: keyToSave }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSecurityError(json.error || 'Failed to save recovery key.');
        return;
      }
      setGeneratedRecoveryKey(keyToSave);
      setHasRecoveryKey(true);
      setSecurityRecoveryInput('');
      notify('Recovery Key saved! Copy and keep it safe for Forgot Password resets.', 'success');
    } catch {
      setSecurityError('Unable to reach server.');
    } finally {
      setSecuritySaving(false);
    }
  };

  const handleLogout = () => {
    const activeToken = tokenRef.current;
    if (activeToken) {
      void fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeToken}` },
      }).catch(() => {});
    }
    onTokenChange(null);
  };

  const persistPortfolio = useCallback(
    (next: PortfolioData, message?: string): Promise<boolean> => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }

      const activeToken = tokenRef.current;
      const contentKey = serializePortfolioContent(next);
      const stamped: PortfolioData = {
        ...next,
        updatedAt: new Date().toISOString(),
      };

      lastSavedJsonRef.current = contentKey;

      const runSave = async (): Promise<boolean> => {
        setSaving(true);
        setAutoSaveState('saving');
        await markPendingSync(true);
        onUpdateDataLocally(stamped);
        await savePortfolioLocally(stamped, true);

        if (!activeToken) {
          setSaving(false);
          setAutoSaveState('error');
          notify('Admin session locked — unlock to sync changes to live site.', 'error');
          return false;
        }

        let resolvedMode = storageModeRef.current;
        try {
          const res = await fetch('/api/portfolio', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${activeToken}`,
            },
            body: JSON.stringify(stamped),
          });

          if (res.status === 401) {
            setAutoSaveState('error');
            setLoginError('Admin session expired. Please unlock again to sync changes.');
            notify('Admin session expired. Unlock again to sync changes.', 'error');
            onTokenChange(null);
            return false;
          }

          if (!res.ok) {
            let errText = `Cloud save failed (HTTP ${res.status}). Changes kept locally in this browser.`;
            try {
              const errJson = (await res.json()) as { error?: string };
              if (errJson?.error) {
                errText = `Cloud save failed: ${errJson.error}. Changes kept in this browser.`;
              }
            } catch {
              // Ignore JSON parse error
            }
            setAutoSaveState('error');
            notify(errText, 'error');
            return false;
          }

          if (isJsonResponse(res)) {
            const json = (await res.json()) as { storageMode?: 'cloud' | 'file' | 'ephemeral' };
            if (json.storageMode) {
              resolvedMode = json.storageMode;
              storageModeRef.current = json.storageMode;
              onStorageModeChange(json.storageMode);
            }
          }

          await markPendingSync(false);
          const stillMatchesLatest =
            serializePortfolioContent(latestDraftRef.current) === contentKey;
          setAutoSaveState(stillMatchesLatest ? 'saved' : 'idle');

          if (message) {
            const suffix =
              resolvedMode === 'cloud'
                ? ' Synced to Redis cloud across all devices.'
                : '';
            notify(`${message}${suffix}`, 'success');
          }
          return true;
        } catch {
          setAutoSaveState('error');
          notify(
            'Could not reach server — changes kept in this browser, not yet synced to live site.',
            'error'
          );
          return false;
        } finally {
          setSaving(false);
        }
      };

      const promise = runSave().finally(() => {
        if (inFlightSaveRef.current === promise) {
          inFlightSaveRef.current = null;
        }
      });
      inFlightSaveRef.current = promise;
      return promise;
    },
    [notify, onStorageModeChange, onTokenChange, onUpdateDataLocally]
  );

  // Automatic debounced save on every single change in draft
  useEffect(() => {
    if (!token) return;
    const serialized = serializePortfolioContent(draft);
    if (serialized === lastSavedJsonRef.current) return;

    setAutoSaveState('saving');
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      void persistPortfolio(latestDraftRef.current);
    }, 400);

    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [draft, token, persistPortfolio]);

  useEffect(() => {
    if (!token) return;
    const handleBeforeUnload = () => {
      if (serializePortfolioContent(latestDraftRef.current) !== lastSavedJsonRef.current) {
        void markPendingSync(true);
        void savePortfolioLocally(latestDraftRef.current, false);
        const body = JSON.stringify({
          ...latestDraftRef.current,
          updatedAt: new Date().toISOString(),
        });
        if (body.length < 60000 && tokenRef.current) {
          void fetch('/api/portfolio', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${tokenRef.current}`,
            },
            body,
            keepalive: true,
          }).catch(() => {});
        }
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (serializePortfolioContent(latestDraftRef.current) !== lastSavedJsonRef.current) {
        void persistPortfolio(latestDraftRef.current);
      }
    };
  }, [token, persistPortfolio]);

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 500, 500, 0.82);
      const next: PortfolioData = {
        ...draft,
        profile: { ...draft.profile, avatarUrl: compressed },
      };
      setDraft(next);
      await persistPortfolio(next, 'Profile avatar saved automatically.');
    } catch {
      notify('Failed to process avatar image.', 'error');
    }
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `savitha_portfolio_backup_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleImportBackup = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as PortfolioData;
        if (parsed && parsed.profile) {
          setDraft(parsed);
          await persistPortfolio(parsed, 'Portfolio backup imported and saved.');
        } else {
          notify('Invalid portfolio backup JSON.', 'error');
        }
      } catch {
        notify('Could not parse backup JSON.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleGenerateSyncUrl = async () => {
    try {
      const fullEncoded = btoa(encodeURIComponent(JSON.stringify(draft)));
      let generatedUrl = '';
      if (fullEncoded.length <= 12000) {
        generatedUrl = `${window.location.origin}${window.location.pathname}?sync=${fullEncoded}`;
      } else {
        const compact: PortfolioData = {
          ...draft,
          profile: {
            ...draft.profile,
            avatarUrl: draft.profile.avatarUrl.startsWith('data:')
              ? '/src/assets/images/savitha-avatar.png'
              : draft.profile.avatarUrl,
          },
          projects: draft.projects.map((p) => ({
            ...p,
            imageUrl: p.imageUrl?.startsWith('data:') ? undefined : p.imageUrl,
          })),
          gallery: (draft.gallery || []).filter((g) => !g.url.startsWith('data:')),
        };
        const compactEncoded = btoa(encodeURIComponent(JSON.stringify(compact)));
        generatedUrl = `${window.location.origin}${window.location.pathname}?sync=${compactEncoded}`;
        notify('Generated text & links Sync Link (use Export/Import JSON to move uploaded photos offline).');
      }
      setSyncUrl(generatedUrl);
      if (generatedUrl.length <= 2400) {
        const qr = await QRCode.toDataURL(generatedUrl, {
          width: 160,
          margin: 1,
          color: { dark: '#818cf8', light: '#0c0c0e' },
        }).catch(() => null);
        setSyncQrUrl(qr);
      } else {
        setSyncQrUrl(null);
      }
    } catch {
      notify('Portfolio data too large for URL encoding; use Export JSON backup.', 'error');
    }
  };

  const handleDeleteSubmission = async (id: string) => {
    if (!token) return;
    await deleteSubmissionLocally(id);
    setSubmissions((prev) => prev.filter((item) => item.id !== id));
    try {
      await fetch(`/api/admin/submissions/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Ignored on static host
    }
    notify('Inquiry deleted.');
  };

  const handleDeleteUploadedFile = async (filename: string) => {
    if (!tokenRef.current) return;
    await removeFileLocally(filename);
    try {
      await fetch(`/api/downloads/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenRef.current}` },
      });
    } catch {
      // Ignored on static host
    }
    await onRefreshUploads();
    window.dispatchEvent(new Event('portfolio-files-updated'));
    broadcastFilesUpdate();
    notify(`Removed ${filename}.`);
  };

  const handleProjectImageUpload = async (projectId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1000, 750, 0.85);
      const next: PortfolioData = {
        ...draft,
        projects: draft.projects.map((p) =>
          p.id === projectId ? { ...p, imageUrl: compressed } : p
        ),
      };
      setDraft(next);
      await persistPortfolio(next, 'Project cover image updated.');
    } catch {
      notify('Failed to upload project image.', 'error');
    }
  };

  const handleAdminCvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.name.toLowerCase().endsWith('.pdf')) {
      notify('Please choose a valid PDF file.', 'error');
      return;
    }
    try {
      const base64Data = await readFileAsDataUrl(file);
      await saveFileLocally({
        filename: file.name,
        size: file.size,
        uploadedAt: new Date().toISOString(),
        url: base64Data,
      });
      const uploadRes = await fetch('/api/upload-cv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tokenRef.current ? { Authorization: `Bearer ${tokenRef.current}` } : {}),
        },
        body: JSON.stringify({ filename: file.name, base64Data }),
      }).catch(() => null);
      await onRefreshUploads();
      window.dispatchEvent(new Event('portfolio-files-updated'));
      broadcastFilesUpdate();
      if (uploadRes && !uploadRes.ok) {
        notify(`Saved CV "${file.name}" locally, but cloud upload failed (${uploadRes.status}).`, 'error');
      } else {
        notify(`Uploaded CV "${file.name}".`);
      }
    } catch {
      notify('Failed to upload CV PDF.', 'error');
    }
  };

  const handleAdminAudioUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(mp3|wav|m4a|ogg|mpeg)$/i.test(file.name) && !file.type.startsWith('audio/')) {
      notify('Please choose a valid audio file (MP3, WAV, M4A, OGG).', 'error');
      return;
    }
    try {
      const base64Data = await readFileAsDataUrl(file);
      await saveFileLocally({
        filename: file.name,
        size: file.size,
        uploadedAt: new Date().toISOString(),
        url: base64Data,
      });
      const uploadRes = await fetch('/api/upload-cv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tokenRef.current ? { Authorization: `Bearer ${tokenRef.current}` } : {}),
        },
        body: JSON.stringify({ filename: file.name, base64Data }),
      }).catch(() => null);
      await onRefreshUploads();
      window.dispatchEvent(new Event('portfolio-files-updated'));
      broadcastFilesUpdate();
      if (uploadRes && !uploadRes.ok) {
        notify(`Saved audio "${file.name}" locally, but cloud upload failed (${uploadRes.status}).`, 'error');
      } else {
        notify(`Uploaded audio track "${file.name}".`);
      }
    } catch {
      notify('Failed to upload audio track.', 'error');
    }
  };

  const handleAdminGalleryUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    try {
      const added = [];
      for (const file of files) {
        if (!isImageFile(file)) continue;
        const url = await compressImageFile(file, 900, 900, 0.8);
        added.push({
          id: `gal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url,
          title: file.name.replace(/\.[^/.]+$/, '') || 'Album Photo',
          caption: '',
          createdAt: new Date().toISOString(),
        });
      }
      if (added.length === 0) {
        notify('Please choose valid image files.', 'error');
        return;
      }
      const next: PortfolioData = {
        ...draft,
        gallery: [...added, ...(draft.gallery || [])],
      };
      setDraft(next);
      await persistPortfolio(next, `Added ${added.length} photo(s) to gallery.`);
    } catch {
      notify('Failed to upload gallery photos.', 'error');
    }
  };

  if (!token) {
    return (
      <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-white/10 bg-[#0c0c0e]/95 p-8 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onBackToPortfolio}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-mono text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Home</span>
            </button>
            {authView === 'forgot' || authView === 'setup' ? (
              <KeyRound className="h-5 w-5 text-indigo-400" />
            ) : (
              <LockKeyhole className="h-5 w-5 text-indigo-400" />
            )}
          </div>

          {authView === 'setup' ? (
            <>
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-slate-100">Set Admin Password</h1>
                <p className="text-xs text-slate-400">
                  Create your Admin Console password and recovery key to protect your portfolio.
                </p>
              </div>

              <form onSubmit={handleSetupInitialPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="setup-passcode" className="block text-xs font-mono text-slate-400">
                    New Password (min 6 characters)
                  </label>
                  <input
                    id="setup-passcode"
                    type="password"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="Create admin password"
                    autoFocus
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-4 py-2.5 text-sm font-mono text-slate-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="setup-confirm" className="block text-xs font-mono text-slate-400">
                    Confirm Password
                  </label>
                  <input
                    id="setup-confirm"
                    type="password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-4 py-2.5 text-sm font-mono text-slate-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="setup-recovery" className="block text-xs font-mono text-slate-400">
                    Recovery Key (optional — auto-generated if left blank)
                  </label>
                  <input
                    id="setup-recovery"
                    type="text"
                    value={recoveryKeyInput}
                    onChange={(e) => setRecoveryKeyInput(e.target.value)}
                    placeholder="e.g. my-secret-recovery-key"
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-4 py-2.5 text-sm font-mono text-slate-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                {loginError && (
                  <p className="rounded-lg border border-red-900/40 bg-red-950/30 p-2.5 text-xs text-red-400">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loggingIn}
                  className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-sm font-semibold text-white hover:from-blue-500 hover:to-indigo-500 transition-all cursor-pointer disabled:opacity-60"
                >
                  {loggingIn ? 'Saving...' : 'Save Password & Open Admin'}
                </button>
              </form>
            </>
          ) : authView === 'forgot' ? (
            <>
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-slate-100">Reset Admin Password</h1>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Enter your Recovery Key (your personal Recovery Key or Vercel <span className="font-mono text-indigo-300">ADMIN_RECOVERY_KEY</span>) to set a new Admin password.
                </p>
              </div>

              {!hasRecoveryKey && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 p-3 text-xs text-amber-200 leading-relaxed">
                  No Recovery Key is saved yet. Add <span className="font-mono text-amber-100">ADMIN_RECOVERY_KEY</span> in Vercel Environment Variables and redeploy, or sign in and generate one under <span className="font-semibold">Password</span>.
                </div>
              )}

              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="reset-recovery" className="block text-xs font-mono text-slate-400">
                    Recovery Key
                  </label>
                  <input
                    id="reset-recovery"
                    type="password"
                    value={recoveryKeyInput}
                    onChange={(e) => setRecoveryKeyInput(e.target.value)}
                    placeholder="Enter Recovery Key"
                    autoFocus
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-4 py-2.5 text-sm font-mono text-slate-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reset-new-password" className="block text-xs font-mono text-slate-400">
                    New Password (min 6 characters)
                  </label>
                  <input
                    id="reset-new-password"
                    type="password"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-4 py-2.5 text-sm font-mono text-slate-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reset-confirm-password" className="block text-xs font-mono text-slate-400">
                    Confirm New Password
                  </label>
                  <input
                    id="reset-confirm-password"
                    type="password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-4 py-2.5 text-sm font-mono text-slate-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                {loginError && (
                  <p className="rounded-lg border border-red-900/40 bg-red-950/30 p-2.5 text-xs text-red-400">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loggingIn}
                  className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-sm font-semibold text-white hover:from-blue-500 hover:to-indigo-500 transition-all cursor-pointer disabled:opacity-60"
                >
                  {loggingIn ? 'Updating Password...' : 'Set New Password & Unlock'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLoginError('');
                    setAuthView('login');
                  }}
                  className="w-full rounded-xl border border-white/10 bg-white/5 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  Back to Passcode Sign In
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-slate-100">Admin Console</h1>
                <p className="text-xs text-slate-400">
                  Enter your passcode to manage portfolio sections, media, and contact inquiries.
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="admin-passcode" className="block text-xs font-mono text-slate-400">
                      Passcode
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginError('');
                        setRecoveryKeyInput('');
                        setNewPasswordInput('');
                        setConfirmPasswordInput('');
                        setAuthView('forgot');
                      }}
                      className="text-xs font-medium text-indigo-400 hover:text-indigo-300 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    id="admin-passcode"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter passcode"
                    autoFocus
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-4 py-2.5 text-sm font-mono text-slate-100 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                {loginError && (
                  <p className="rounded-lg border border-red-900/40 bg-red-950/30 p-2.5 text-xs text-red-400">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loggingIn}
                  className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-sm font-semibold text-white hover:from-blue-500 hover:to-indigo-500 transition-all cursor-pointer disabled:opacity-60"
                >
                  {loggingIn ? 'Verifying...' : 'Unlock Workspace'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: AdminSection; label: string; icon: typeof User }> = [
    { id: 'profile', label: 'Profile & Stats', icon: User },
    { id: 'experience', label: 'Experience', icon: Briefcase },
    { id: 'projects', label: 'Projects', icon: Code2 },
    { id: 'skills', label: 'Skills', icon: FileText },
    { id: 'education', label: 'Education', icon: GraduationCap },
    { id: 'gallery', label: 'Gallery & CVs', icon: ImageIcon },
    { id: 'inbox', label: `Inbox (${submissions.length})`, icon: Inbox },
  ];

  return (
    <div className="relative z-10 min-h-screen w-full overflow-x-hidden px-3 pt-4 pb-24 sm:px-6 sm:pt-6 md:px-8 md:pt-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Admin Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0c0c0e]/90 px-4 py-3.5 backdrop-blur-md sm:gap-4 sm:px-5 sm:py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={async () => {
                if (autoSaveTimerRef.current !== null) {
                  window.clearTimeout(autoSaveTimerRef.current);
                  autoSaveTimerRef.current = null;
                }
                if (inFlightSaveRef.current) {
                  await inFlightSaveRef.current;
                }
                if (serializePortfolioContent(latestDraftRef.current) !== lastSavedJsonRef.current) {
                  await persistPortfolio(latestDraftRef.current);
                }
                onBackToPortfolio();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Home</span>
            </button>
            <h1 className="text-lg font-bold text-slate-100">Admin Workspace</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateSyncUrl}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5 text-teal-400" />
              <span>Sync Link</span>
            </button>

            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-indigo-400" />
              <span>Export JSON</span>
            </button>

            <label className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-teal-400" />
              <span>Import JSON</span>
              <input type="file" accept=".json" onChange={handleImportBackup} className="sr-only" />
            </label>

            <span
              className={`text-xs font-mono ${
                autoSaveState === 'error'
                  ? 'text-red-400'
                  : autoSaveState === 'saving'
                    ? 'text-indigo-300'
                    : 'text-emerald-400'
              }`}
            >
              {autoSaveState === 'saving'
                ? 'Saving...'
                : autoSaveState === 'error'
                  ? 'Sync failed (kept locally)'
                  : autoSaveState === 'idle'
                    ? 'Unsaved edits'
                    : 'Saved automatically'}
            </span>

            <button
              type="button"
              onClick={() => void persistPortfolio(latestDraftRef.current, 'All portfolio changes saved!')}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Now'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSecurityError('');
                setSecurityModalOpen((prev) => !prev);
              }}
              title="Password & Recovery Key"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                securityModalOpen
                  ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
              <span>Password</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Lock Admin Console"
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-900/40 bg-red-950/30 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-950/50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Lock</span>
            </button>
          </div>
        </header>

        {generatedRecoveryKey && (
          <div className="flex flex-col gap-3 rounded-xl border border-indigo-400/40 bg-indigo-950/40 p-4 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="font-bold text-indigo-200">
                Save Your Recovery Key (shown once)
              </p>
              <p className="text-slate-300">
                Keep this key somewhere safe—you can use it anytime in &quot;Forgot password?&quot; to set a new Admin password.
              </p>
              <p className="font-mono text-sm font-bold text-white select-all">
                {generatedRecoveryKey}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(generatedRecoveryKey);
                  setCopiedRecovery(true);
                  setTimeout(() => setCopiedRecovery(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 font-semibold text-white hover:bg-indigo-400 cursor-pointer"
              >
                {copiedRecovery ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedRecovery ? 'Copied' : 'Copy Key'}</span>
              </button>
              <button
                type="button"
                onClick={() => setGeneratedRecoveryKey(null)}
                aria-label="Dismiss recovery key"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {securityModalOpen && (
          <div className="grid grid-cols-1 gap-6 rounded-2xl border border-indigo-500/30 bg-[#0c0c0e]/95 p-5 backdrop-blur-md md:grid-cols-2">
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-100">Change Admin Password</h2>
              </div>
              <input
                type="password"
                value={currentPasswordInput}
                onChange={(e) => setCurrentPasswordInput(e.target.value)}
                placeholder="Current password"
                className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-xs font-mono text-slate-100 outline-none focus:border-indigo-500"
              />
              <input
                type="password"
                value={securityNewPassword}
                onChange={(e) => setSecurityNewPassword(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-xs font-mono text-slate-100 outline-none focus:border-indigo-500"
              />
              <input
                type="password"
                value={securityConfirmPassword}
                onChange={(e) => setSecurityConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-xs font-mono text-slate-100 outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={securitySaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer disabled:opacity-60"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{securitySaving ? 'Updating...' : 'Update Password'}</span>
              </button>
            </form>

            <div className="space-y-3 border-t border-white/10 pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-100">Forgot-Password Recovery Key</h2>
                <button
                  type="button"
                  onClick={() => setSecurityModalOpen(false)}
                  aria-label="Close password settings"
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Status:{' '}
                <span className={hasRecoveryKey ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                  {hasRecoveryKey ? 'Recovery Key configured' : 'Not configured yet'}
                </span>
                . Set a custom key or generate one so you can reset your password anytime.
              </p>
              <input
                type="text"
                value={securityRecoveryInput}
                onChange={(e) => setSecurityRecoveryInput(e.target.value)}
                placeholder="Custom Recovery Key (or leave blank to generate)"
                className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-xs font-mono text-slate-100 outline-none focus:border-teal-500"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={securitySaving}
                  onClick={() => void handleSaveRecoveryKey()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500 cursor-pointer disabled:opacity-60"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>
                    {securityRecoveryInput.trim() ? 'Save Custom Key' : 'Generate New Recovery Key'}
                  </span>
                </button>
              </div>
              {securityError && (
                <p className="rounded-lg border border-red-900/40 bg-red-950/30 p-2 text-xs text-red-400">
                  {securityError}
                </p>
              )}
            </div>
          </div>
        )}

        {storageMode === 'ephemeral' && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/35 px-4 py-3 text-xs text-amber-200 leading-relaxed">
            Vercel temporary storage is active: connect an Upstash Redis / Vercel KV database in your Vercel project Storage tab so changes sync permanently across all devices automatically.
          </div>
        )}

        {statusMessage && (
          <div
            role={statusMessage.type === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`fixed top-4 left-1/2 z-50 flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium backdrop-blur-xl ${
              statusMessage.type === 'error'
                ? 'border-red-400/50 bg-[#1f0b0e]/95 text-red-100 shadow-[0_18px_45px_rgba(239,68,68,0.35)]'
                : 'border-emerald-400/50 bg-[#081912]/95 text-emerald-100 shadow-[0_18px_45px_rgba(16,185,129,0.35)]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {statusMessage.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              )}
              <span>{statusMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              aria-label="Dismiss save alert"
              className={`rounded-lg p-1 cursor-pointer ${
                statusMessage.type === 'error'
                  ? 'text-red-300 hover:bg-red-500/20 hover:text-white'
                  : 'text-emerald-300 hover:bg-emerald-500/20 hover:text-white'
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {syncUrl && (
          <div className="flex flex-col gap-3 rounded-xl border border-teal-500/30 bg-[#0c0c0e] p-3.5 text-xs sm:flex-row sm:items-center">
            {syncQrUrl && (
              <img
                src={syncQrUrl}
                alt="Mobile sync QR code"
                className="h-24 w-24 shrink-0 self-center rounded-lg border border-white/10"
              />
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-mono text-[11px] text-teal-400">
                Open this Sync Link on mobile (or scan QR) to transfer your current portfolio edits:
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={syncUrl}
                  onClick={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#050506] px-2.5 py-1.5 font-mono text-slate-300 outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(syncUrl);
                    setCopiedSync(true);
                    setTimeout(() => setCopiedSync(false), 2000);
                  }}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-teal-500 px-3 py-1.5 font-semibold text-neutral-950 cursor-pointer"
                >
                  {copiedSync ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedSync ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSyncUrl(null);
                    setSyncQrUrl(null);
                  }}
                  aria-label="Close sync link panel"
                  className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  section === tab.id
                    ? 'border border-indigo-500/40 bg-indigo-500/15 text-indigo-300 font-semibold'
                    : 'border border-white/10 bg-[#0c0c0e]/70 text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Section Editor Body */}
        <div className="rounded-2xl border border-white/10 bg-[#0c0c0e]/85 p-4 backdrop-blur-md sm:p-6">
          {section === 'profile' && (
            <div className="space-y-6">
              <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
                <div className="relative h-48 w-40 shrink-0 overflow-hidden rounded-2xl border border-indigo-500/30 bg-[#050506] shadow-xl">
                  <img
                    src={draft.profile.avatarUrl || DEFAULT_AVATAR_URL}
                    alt={draft.profile.name}
                    onError={(e) => {
                      if (e.currentTarget.src !== DEFAULT_AVATAR_URL) {
                        e.currentTarget.src = DEFAULT_AVATAR_URL;
                      }
                    }}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div className="space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-100">Profile Photo (Admin Only)</h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Only you can update this photo from the Admin Console. Displayed at balanced portrait size on your portfolio.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload New Photo</span>
                      <input type="file" accept="image/*" onChange={handleAvatarChange} className="sr-only" />
                    </label>
                    {draft.profile.avatarUrl !== DEFAULT_AVATAR_URL && (
                      <button
                        type="button"
                        onClick={() => {
                          const next: PortfolioData = {
                            ...draft,
                            profile: { ...draft.profile, avatarUrl: DEFAULT_AVATAR_URL },
                          };
                          setDraft(next);
                          void persistPortfolio(next, 'Profile photo reset to default.');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
                        <span>Reset Default</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-mono text-slate-400">Display Name</label>
                  <input
                    type="text"
                    value={draft.profile.name}
                    onChange={(e) =>
                      setDraft({ ...draft, profile: { ...draft.profile, name: e.target.value } })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-sm text-slate-200 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-mono text-slate-400">Role Title</label>
                  <input
                    type="text"
                    value={draft.profile.title}
                    onChange={(e) =>
                      setDraft({ ...draft, profile: { ...draft.profile, title: e.target.value } })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-sm text-slate-200 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-mono text-slate-400">Location</label>
                  <input
                    type="text"
                    value={draft.profile.location}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        profile: { ...draft.profile, location: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-sm text-slate-200 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-mono text-slate-400">Availability Status</label>
                  <input
                    type="text"
                    value={draft.profile.availabilityText ?? 'Actively Seeking Opportunities'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        profile: { ...draft.profile, availabilityText: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-sm text-slate-200 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Dynamic Phone Numbers (Primary, Alternate & Add/Delete) */}
              {(() => {
                const phones = getNormalizedPhones(draft.profile);
                const emails = getNormalizedEmails(draft.profile);
                const customFields = getNormalizedCustomFields(draft.profile);

                const updatePhones = (nextPhones: ContactFieldItem[]) => {
                  setDraft({
                    ...draft,
                    profile: syncProfileContacts(draft.profile, nextPhones, emails, customFields),
                  });
                };

                const updateEmails = (nextEmails: ContactFieldItem[]) => {
                  setDraft({
                    ...draft,
                    profile: syncProfileContacts(draft.profile, phones, nextEmails, customFields),
                  });
                };

                const updateCustomFields = (nextCustom: ContactFieldItem[]) => {
                  setDraft({
                    ...draft,
                    profile: syncProfileContacts(draft.profile, phones, emails, nextCustom),
                  });
                };

                return (
                  <div className="space-y-6 border-t border-white/10 pt-5">
                    {/* Phone Numbers */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Phone className="h-4 w-4 text-indigo-400" />
                          <h3 className="text-sm font-bold text-slate-200">
                            Phone Numbers (Primary, Alternate &amp; More)
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updatePhones([
                              ...phones,
                              {
                              id: `phone-${Date.now()}`,
                              label:
                                phones.length === 0
                                  ? 'Primary'
                                  : phones.length === 1
                                    ? 'Alternate'
                                    : 'Additional',
                              value: '',
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Number</span>
                      </button>
                    </div>

                    {phones.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-white/10 bg-[#050506]/60 px-4 py-3 text-xs text-slate-400">
                        No phone numbers listed. Click &quot;Add Number&quot; to add one.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {phones.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className={`flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center ${
                              idx === 0
                                ? 'border-indigo-500/45 bg-indigo-500/10'
                                : 'border-white/10 bg-[#050506]/80'
                            }`}
                          >
                            {idx === 0 ? (
                              <span className="shrink-0 self-start rounded-md bg-indigo-500/25 px-2 py-1 text-[10px] font-mono font-bold uppercase text-indigo-200 sm:self-center">
                                Primary
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  updatePhones(promoteContactToPrimary(phones, idx))
                                }
                                className="shrink-0 self-start rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-mono text-slate-300 hover:border-indigo-400/50 hover:text-indigo-200 cursor-pointer sm:self-center"
                              >
                                Make Primary
                              </button>
                            )}
                            <input
                              type="text"
                              value={item.label}
                              placeholder={idx === 0 ? 'Primary' : 'Alternate'}
                                onChange={(e) => {
                                  const next = [...phones];
                                  next[idx] = { ...item, label: e.target.value };
                                  updatePhones(next);
                                }}
                                aria-label="Phone label"
                                className="w-full rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs font-mono text-indigo-300 outline-none focus:border-indigo-500 sm:w-40"
                              />
                              <input
                                type="text"
                                value={item.value}
                                placeholder="+91-9187109818"
                                onChange={(e) => {
                                  const next = [...phones];
                                  next[idx] = { ...item, value: e.target.value };
                                  updatePhones(next);
                                }}
                                aria-label="Phone number"
                                className="flex-1 rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-sm tabular-nums text-slate-100 outline-none focus:border-indigo-500"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updatePhones(phones.filter((_, i) => i !== idx))
                                }
                                title="Delete phone number"
                                aria-label="Delete phone number"
                                className="inline-flex items-center justify-center gap-1 self-end rounded-lg border border-red-900/40 bg-red-950/30 px-2.5 py-2 text-xs text-red-300 hover:bg-red-950/60 cursor-pointer sm:self-center"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span className="sm:hidden">Delete</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Email Addresses */}
                    <div className="space-y-3 border-t border-white/10 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-teal-400" />
                          <h3 className="text-sm font-bold text-slate-200">
                            Email Addresses (Primary, Alternate &amp; More)
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateEmails([
                              ...emails,
                              {
                              id: `email-${Date.now()}`,
                              label:
                                emails.length === 0
                                  ? 'Primary'
                                  : emails.length === 1
                                    ? 'Alternate'
                                    : 'Additional',
                              value: '',
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Email</span>
                      </button>
                    </div>

                    {emails.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-white/10 bg-[#050506]/60 px-4 py-3 text-xs text-slate-400">
                        No email addresses listed. Click &quot;Add Email&quot; to add one.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {emails.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className={`flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center ${
                              idx === 0
                                ? 'border-teal-500/45 bg-teal-500/10'
                                : 'border-white/10 bg-[#050506]/80'
                            }`}
                          >
                            {idx === 0 ? (
                              <span className="shrink-0 self-start rounded-md bg-teal-500/25 px-2 py-1 text-[10px] font-mono font-bold uppercase text-teal-200 sm:self-center">
                                Primary
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  updateEmails(promoteContactToPrimary(emails, idx))
                                }
                                className="shrink-0 self-start rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-mono text-slate-300 hover:border-teal-400/50 hover:text-teal-200 cursor-pointer sm:self-center"
                              >
                                Make Primary
                              </button>
                            )}
                            <input
                              type="text"
                              value={item.label}
                              placeholder={idx === 0 ? 'Primary' : 'Alternate'}
                                onChange={(e) => {
                                  const next = [...emails];
                                  next[idx] = { ...item, label: e.target.value };
                                  updateEmails(next);
                                }}
                                aria-label="Email label"
                                className="w-full rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs font-mono text-teal-300 outline-none focus:border-teal-500 sm:w-40"
                              />
                              <input
                                type="email"
                                value={item.value}
                                placeholder="name@domain.com"
                                onChange={(e) => {
                                  const next = [...emails];
                                  next[idx] = { ...item, value: e.target.value };
                                  updateEmails(next);
                                }}
                                aria-label="Email address"
                                className="flex-1 rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-sm text-slate-100 outline-none focus:border-teal-500"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateEmails(emails.filter((_, i) => i !== idx))
                                }
                                title="Delete email"
                                aria-label="Delete email"
                                className="inline-flex items-center justify-center gap-1 self-end rounded-lg border border-red-900/40 bg-red-950/30 px-2.5 py-2 text-xs text-red-300 hover:bg-red-950/60 cursor-pointer sm:self-center"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span className="sm:hidden">Delete</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Custom New Contact / Profile Fields */}
                    <div className="space-y-3 border-t border-white/10 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-200">
                            Custom Contact &amp; Profile Fields
                          </h3>
                          <p className="text-xs text-slate-400">
                            Create custom fields (e.g., WhatsApp, Notice Period, Work Authorization, Telegram) shown on your portfolio.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateCustomFields([
                              ...customFields,
                              {
                                id: `field-${Date.now()}`,
                                label: 'New Field',
                                value: '',
                              },
                            ])
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add New Field</span>
                        </button>
                      </div>

                      {customFields.length > 0 && (
                        <div className="space-y-2.5">
                          {customFields.map((item, idx) => (
                            <div
                              key={item.id || idx}
                              className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#050506]/80 p-3 sm:flex-row sm:items-center"
                            >
                              <input
                                type="text"
                                value={item.label}
                                placeholder="Field Label (e.g. Notice Period)"
                                onChange={(e) => {
                                  const next = [...customFields];
                                  next[idx] = { ...item, label: e.target.value };
                                  updateCustomFields(next);
                                }}
                                aria-label="Custom field label"
                                className="w-full rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs font-mono text-indigo-300 outline-none focus:border-indigo-500 sm:w-48"
                              />
                              <input
                                type="text"
                                value={item.value}
                                placeholder="Value (e.g. Immediate / 15 Days)"
                                onChange={(e) => {
                                  const next = [...customFields];
                                  next[idx] = { ...item, value: e.target.value };
                                  updateCustomFields(next);
                                }}
                                aria-label="Custom field value"
                                className="flex-1 rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateCustomFields(customFields.filter((_, i) => i !== idx))
                                }
                                title="Delete custom field"
                                aria-label="Delete custom field"
                                className="inline-flex items-center justify-center gap-1 self-end rounded-lg border border-red-900/40 bg-red-950/30 px-2.5 py-2 text-xs text-red-300 hover:bg-red-950/60 cursor-pointer sm:self-center"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span className="sm:hidden">Delete</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-4 border-t border-white/10 pt-4">
                <h3 className="text-sm font-bold text-slate-200">Social Links (LinkedIn, GitHub, Twitter, Website)</h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-mono text-indigo-300">LinkedIn URL</label>
                    <input
                      type="url"
                      value={draft.profile.socials?.linkedin || ''}
                      placeholder="https://www.linkedin.com/in/your-handle"
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          profile: {
                            ...draft.profile,
                            socials: { ...draft.profile.socials, linkedin: e.target.value },
                          },
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-sm font-mono text-slate-200 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-mono text-slate-400">GitHub URL</label>
                    <input
                      type="url"
                      value={draft.profile.socials?.github || ''}
                      placeholder="https://github.com/your-handle"
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          profile: {
                            ...draft.profile,
                            socials: { ...draft.profile.socials, github: e.target.value },
                          },
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-sm font-mono text-slate-200 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-mono text-slate-400">Twitter / X URL</label>
                    <input
                      type="url"
                      value={draft.profile.socials?.twitter || ''}
                      placeholder="https://twitter.com/your-handle"
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          profile: {
                            ...draft.profile,
                            socials: { ...draft.profile.socials, twitter: e.target.value },
                          },
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-sm font-mono text-slate-200 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-mono text-slate-400">Portfolio Website URL</label>
                    <input
                      type="url"
                      value={draft.profile.socials?.website || ''}
                      placeholder="https://your-site.vercel.app"
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          profile: {
                            ...draft.profile,
                            socials: { ...draft.profile.socials, website: e.target.value },
                          },
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-sm font-mono text-slate-200 outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 border-t border-white/10 pt-4">
                <h3 className="text-sm font-bold text-slate-200">Hero Banner &amp; Bio</h3>
                <div>
                  <label className="mb-1 block text-xs font-mono text-slate-400">Hero Headline</label>
                  <input
                    type="text"
                    value={
                      draft.profile.heroHeadline ??
                      'Designing Scalable Architectures for Web Ecosystems.'
                    }
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        profile: { ...draft.profile, heroHeadline: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#050506] px-3.5 py-2 text-sm text-slate-200 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-mono text-slate-400">Hero Subtitle</label>
                  <textarea
                    rows={2}
                    value={
                      draft.profile.heroSubtitle ??
                      'I structure high-performance web products, interactive layouts, and solid APIs. Check out my timeline resume or reach out to arrange an interview.'
                    }
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        profile: { ...draft.profile, heroSubtitle: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#050506] p-3 text-sm text-slate-200 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-mono text-slate-400">About Me Bio</label>
                  <textarea
                    rows={4}
                    value={draft.profile.bio}
                    onChange={(e) =>
                      setDraft({ ...draft, profile: { ...draft.profile, bio: e.target.value } })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#050506] p-3 text-sm text-slate-200 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-200">Key Metrics Strip</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        stats: [...draft.stats, { label: 'New Metric', val: '100%' }],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Metric</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {draft.stats.map((stat, idx) => (
                    <div key={idx} className="space-y-2 rounded-xl border border-white/10 bg-[#050506] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={stat.val}
                          onChange={(e) => {
                            const next = [...draft.stats];
                            next[idx] = { ...stat, val: e.target.value };
                            setDraft({ ...draft, stats: next });
                          }}
                          className="w-full bg-transparent text-sm font-mono font-bold text-indigo-300 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              stats: draft.stats.filter((_, i) => i !== idx),
                            })
                          }
                          aria-label="Remove metric"
                          className="text-red-400 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={stat.label}
                        onChange={(e) => {
                          const next = [...draft.stats];
                          next[idx] = { ...stat, label: e.target.value };
                          setDraft({ ...draft, stats: next });
                        }}
                        className="w-full bg-transparent text-xs text-slate-400 outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() =>
                    void persistPortfolio(
                      latestDraftRef.current,
                      'All profile & contact changes saved!'
                    )
                  }
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 hover:from-blue-500 hover:to-indigo-500 transition-all cursor-pointer disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>{saving ? 'Saving...' : 'Save Contact & Profile Changes'}</span>
                </button>
              </div>
            </div>
          )}

          {section === 'experience' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-200">Work Experience</h2>
                <button
                  type="button"
                  onClick={() => {
                    const item: ExperienceItem = {
                      id: `exp-${Date.now()}`,
                      company: 'New Organization',
                      role: 'Senior Engineer',
                      duration: '2025 - Present',
                      description: 'Describe key architectural contributions and impact.',
                      skills: ['TypeScript', 'React'],
                    };
                    setDraft({ ...draft, experience: [item, ...draft.experience] });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Role</span>
                </button>
              </div>

              {draft.experience.map((exp, idx) => (
                <div key={exp.id} className="space-y-3 rounded-xl border border-white/10 bg-[#050506] p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      value={exp.role}
                      placeholder="Role"
                      onChange={(e) => {
                        const next = [...draft.experience];
                        next[idx] = { ...exp, role: e.target.value };
                        setDraft({ ...draft, experience: next });
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      value={exp.company}
                      placeholder="Company"
                      onChange={(e) => {
                        const next = [...draft.experience];
                        next[idx] = { ...exp, company: e.target.value };
                        setDraft({ ...draft, experience: next });
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      value={exp.duration}
                      placeholder="Duration"
                      onChange={(e) => {
                        const next = [...draft.experience];
                        next[idx] = { ...exp, duration: e.target.value };
                        setDraft({ ...draft, experience: next });
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs font-mono text-slate-200"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={exp.description}
                    onChange={(e) => {
                      const next = [...draft.experience];
                      next[idx] = { ...exp, description: e.target.value };
                      setDraft({ ...draft, experience: next });
                    }}
                    className="w-full rounded-lg border border-white/10 bg-[#0c0c0e] p-2.5 text-xs text-slate-300"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <input
                      type="text"
                      value={exp.skills.join(', ')}
                      placeholder="Comma-separated skills"
                      onChange={(e) => {
                        const next = [...draft.experience];
                        next[idx] = {
                          ...exp,
                          skills: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setDraft({ ...draft, experience: next });
                      }}
                      className="flex-1 rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-1.5 text-xs font-mono text-indigo-300"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          experience: draft.experience.filter((x) => x.id !== exp.id),
                        })
                      }
                      aria-label="Remove role"
                      className="rounded-lg p-2 text-red-400 hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {section === 'projects' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-200">Projects</h2>
                <button
                  type="button"
                  onClick={() => {
                    const item: ProjectItem = {
                      id: `proj-${Date.now()}`,
                      title: 'New Project',
                      description: 'Brief summary of architecture and engineering outcome.',
                      githubUrl: 'https://github.com',
                      technologies: ['React', 'TypeScript'],
                    };
                    setDraft({ ...draft, projects: [item, ...draft.projects] });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Project</span>
                </button>
              </div>

              {draft.projects.map((proj, idx) => (
                <div key={proj.id} className="space-y-3 rounded-xl border border-white/10 bg-[#050506] p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    {proj.imageUrl && (
                      <img
                        src={proj.imageUrl}
                        alt={proj.title}
                        className="h-24 w-36 shrink-0 rounded-lg border border-white/10 object-cover"
                      />
                    )}
                    <label className="inline-flex items-center gap-1.5 self-start rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer">
                      <Upload className="h-3.5 w-3.5 text-indigo-400" />
                      <span>{proj.imageUrl ? 'Change Project Image' : 'Upload Project Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleProjectImageUpload(proj.id, e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      value={proj.title}
                      placeholder="Project Title"
                      onChange={(e) => {
                        const next = [...draft.projects];
                        next[idx] = { ...proj, title: e.target.value };
                        setDraft({ ...draft, projects: next });
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      value={proj.liveUrl || ''}
                      placeholder="Live Demo URL"
                      onChange={(e) => {
                        const next = [...draft.projects];
                        next[idx] = { ...proj, liveUrl: e.target.value };
                        setDraft({ ...draft, projects: next });
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs font-mono text-slate-200"
                    />
                    <input
                      type="text"
                      value={proj.githubUrl || ''}
                      placeholder="Source Repository URL"
                      onChange={(e) => {
                        const next = [...draft.projects];
                        next[idx] = { ...proj, githubUrl: e.target.value };
                        setDraft({ ...draft, projects: next });
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs font-mono text-slate-200"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={proj.description}
                    onChange={(e) => {
                      const next = [...draft.projects];
                      next[idx] = { ...proj, description: e.target.value };
                      setDraft({ ...draft, projects: next });
                    }}
                    className="w-full rounded-lg border border-white/10 bg-[#0c0c0e] p-2.5 text-xs text-slate-300"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <input
                      type="text"
                      value={proj.technologies.join(', ')}
                      placeholder="Technologies (comma-separated)"
                      onChange={(e) => {
                        const next = [...draft.projects];
                        next[idx] = {
                          ...proj,
                          technologies: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setDraft({ ...draft, projects: next });
                      }}
                      className="flex-1 rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-1.5 text-xs font-mono text-indigo-300"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          projects: draft.projects.filter((x) => x.id !== proj.id),
                        })
                      }
                      aria-label="Remove project"
                      className="rounded-lg p-2 text-red-400 hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {section === 'skills' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-200">Expertise Matrix</h2>
                <button
                  type="button"
                  onClick={() => {
                    const item: SkillItem = {
                      id: `s-${Date.now()}`,
                      name: 'New Skill',
                      category: 'Frontend',
                      level: 85,
                    };
                    setDraft({ ...draft, skills: [...draft.skills, item] });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Skill</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {draft.skills.map((skill, idx) => (
                  <div
                    key={skill.id}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#050506] p-3 sm:flex-nowrap"
                  >
                    <input
                      type="text"
                      value={skill.name}
                      onChange={(e) => {
                        const next = [...draft.skills];
                        next[idx] = { ...skill, name: e.target.value };
                        setDraft({ ...draft, skills: next });
                      }}
                      className="min-w-[140px] flex-1 rounded-lg border border-white/10 bg-[#0c0c0e] px-2.5 py-1.5 text-xs text-slate-200"
                    />
                    <select
                      value={skill.category}
                      onChange={(e) => {
                        const next = [...draft.skills];
                        next[idx] = { ...skill, category: e.target.value };
                        setDraft({ ...draft, skills: next });
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0c0e] px-2 py-1.5 text-xs text-slate-300"
                    >
                      <option value="Frontend">Frontend</option>
                      <option value="Backend">Backend</option>
                      <option value="Tools">Tools</option>
                      <option value="Soft Skills">Soft Skills</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={skill.level}
                      onChange={(e) => {
                        const next = [...draft.skills];
                        next[idx] = { ...skill, level: Number(e.target.value) || 0 };
                        setDraft({ ...draft, skills: next });
                      }}
                      className="w-16 rounded-lg border border-white/10 bg-[#0c0c0e] px-2 py-1.5 text-xs font-mono text-indigo-300 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({ ...draft, skills: draft.skills.filter((s) => s.id !== skill.id) })
                      }
                      aria-label="Remove skill"
                      className="rounded-lg p-1.5 text-red-400 hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'education' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-200">Education</h2>
                <button
                  type="button"
                  onClick={() => {
                    const item: EducationItem = {
                      id: `edu-${Date.now()}`,
                      institution: 'University Name',
                      degree: 'Degree Program',
                      duration: '2020 - 2024',
                      description: '',
                    };
                    setDraft({ ...draft, education: [...draft.education, item] });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Degree</span>
                </button>
              </div>

              {draft.education.map((edu, idx) => (
                <div key={edu.id} className="space-y-3 rounded-xl border border-white/10 bg-[#050506] p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      value={edu.degree}
                      placeholder="Degree"
                      onChange={(e) => {
                        const next = [...draft.education];
                        next[idx] = { ...edu, degree: e.target.value };
                        setDraft({ ...draft, education: next });
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      value={edu.institution}
                      placeholder="Institution"
                      onChange={(e) => {
                        const next = [...draft.education];
                        next[idx] = { ...edu, institution: e.target.value };
                        setDraft({ ...draft, education: next });
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs text-slate-200"
                    />
                    <input
                      type="text"
                      value={edu.duration}
                      placeholder="Duration"
                      onChange={(e) => {
                        const next = [...draft.education];
                        next[idx] = { ...edu, duration: e.target.value };
                        setDraft({ ...draft, education: next });
                      }}
                      className="rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-2 text-xs font-mono text-slate-200"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="text"
                      value={edu.description || ''}
                      placeholder="Highlights or specialization"
                      onChange={(e) => {
                        const next = [...draft.education];
                        next[idx] = { ...edu, description: e.target.value };
                        setDraft({ ...draft, education: next });
                      }}
                      className="flex-1 rounded-lg border border-white/10 bg-[#0c0c0e] px-3 py-1.5 text-xs text-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          education: draft.education.filter((x) => x.id !== edu.id),
                        })
                      }
                      aria-label="Remove degree"
                      className="rounded-lg p-2 text-red-400 hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {section === 'gallery' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-200">Uploaded CV Documents</h2>
                  <label className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload CV (PDF)</span>
                    <input type="file" accept=".pdf" onChange={handleAdminCvUpload} className="sr-only" />
                  </label>
                </div>
                {uploadedFiles.filter((f) => f.filename.toLowerCase().endsWith('.pdf')).length === 0 ? (
                  <p className="text-xs text-slate-400">No custom CV files uploaded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {uploadedFiles
                      .filter((f) => f.filename.toLowerCase().endsWith('.pdf'))
                      .map((file) => (
                        <div
                          key={file.filename}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-[#050506] px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-mono font-semibold text-slate-200">{file.filename}</p>
                            <p className="text-slate-400 tabular-nums">
                              {Math.max(1, Math.round(file.size / 1024))} KB
                            </p>
                          </div>
                          {file.filename !== 'Resume_Savitha_S.pdf' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUploadedFile(file.filename)}
                              className="rounded-lg p-1.5 text-red-400 hover:bg-red-950/40 cursor-pointer"
                              aria-label={`Delete ${file.filename}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 border-t border-white/10 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-200">
                    <Music className="h-4 w-4 text-indigo-400" />
                    <span>Custom Audio Tracks (Optional)</span>
                  </h2>
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-teal-400" />
                    <span>Upload Audio Track</span>
                    <input type="file" accept="audio/*" onChange={handleAdminAudioUpload} className="sr-only" />
                  </label>
                </div>
                {uploadedFiles.filter((f) => /\.(mp3|wav|m4a|ogg|mpeg)$/i.test(f.filename)).length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Using built-in developer focus synth tracks. Upload a custom MP3/WAV here if desired.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {uploadedFiles
                      .filter((f) => /\.(mp3|wav|m4a|ogg|mpeg)$/i.test(f.filename))
                      .map((file) => (
                        <div
                          key={file.filename}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-[#050506] px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-mono font-semibold text-slate-200">{file.filename}</p>
                            <p className="text-slate-400 tabular-nums">
                              {Math.max(1, Math.round(file.size / 1024))} KB
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteUploadedFile(file.filename)}
                            className="rounded-lg p-1.5 text-red-400 hover:bg-red-950/40 cursor-pointer"
                            aria-label={`Delete ${file.filename}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 border-t border-white/10 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-200">
                    Album Gallery ({(draft.gallery || []).length})
                  </h2>
                  <label className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Photos</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleAdminGalleryUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
                {(draft.gallery || []).length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No photos in the album yet. Upload photos here to publish them to your Album Gallery.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                    {(draft.gallery || []).map((photo, idx) => (
                      <div
                        key={photo.id}
                        className="overflow-hidden rounded-xl border border-white/10 bg-[#050506]"
                      >
                        <img
                          src={photo.url}
                          alt={photo.title}
                          className="aspect-square w-full object-cover"
                        />
                        <div className="space-y-2 p-3">
                          <input
                            type="text"
                            value={photo.title}
                            placeholder="Photo Title"
                            onChange={(e) => {
                              const nextGallery = [...(draft.gallery || [])];
                              nextGallery[idx] = { ...photo, title: e.target.value };
                              setDraft({ ...draft, gallery: nextGallery });
                            }}
                            className="w-full rounded-lg border border-white/10 bg-[#0c0c0e] px-2.5 py-1.5 text-xs text-slate-200"
                          />
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={photo.caption || ''}
                              placeholder="Caption (optional)"
                              onChange={(e) => {
                                const nextGallery = [...(draft.gallery || [])];
                                nextGallery[idx] = { ...photo, caption: e.target.value };
                                setDraft({ ...draft, gallery: nextGallery });
                              }}
                              className="w-full rounded-lg border border-white/10 bg-[#0c0c0e] px-2.5 py-1.5 text-xs text-slate-400"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const next: PortfolioData = {
                                  ...draft,
                                  gallery: (draft.gallery || []).filter((g) => g.id !== photo.id),
                                };
                                setDraft(next);
                                void persistPortfolio(next, 'Photo deleted from Album Gallery.');
                              }}
                              aria-label="Remove photo"
                              className="rounded-lg p-1.5 text-red-400 hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'inbox' && (
            <div className="space-y-4">
              <h2 className="text-sm font-bold text-slate-200">Contact Inquiries</h2>
              {loadingInbox ? (
                <p className="text-xs text-slate-400">Loading inquiries...</p>
              ) : submissions.length === 0 ? (
                <p className="text-xs text-slate-400">No contact submissions received yet.</p>
              ) : (
                <div className="space-y-3">
                  {submissions.map((item) => (
                    <div
                      key={item.id}
                      className="space-y-2 rounded-xl border border-white/10 bg-[#050506] p-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h3 className="text-sm font-bold text-slate-100">{item.subject}</h3>
                          <p className="text-xs font-mono text-indigo-400">
                            {item.name} · {item.email}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubmission(item.id)}
                          aria-label="Delete inquiry"
                          className="rounded-lg p-1.5 text-red-400 hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{item.message}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
