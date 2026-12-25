/// <reference types="vite/client" />
interface DesktopSettings {
  openAtLogin: boolean;
  startupAllowed: boolean;
  runInBackground: boolean;
  remindersEnabled: boolean;
  pausedUntil: string | null;
  studyTimes: string[];
}

type DesktopChanges = Partial<DesktopSettings> & { pauseUntilTomorrow?: true };

interface Window {
  nhoTuDesktop?: {
    getSettings(): Promise<DesktopSettings>;
    updateSettings(changes: DesktopChanges): Promise<DesktopSettings>;
    publishSchedule(schedule: { due: { id: string; due: string }[]; newCount: number; nextDue: number | null }): void;
    onRefreshSchedule(callback: () => void): () => void;
    onOpenStudy(callback: () => void): () => void;
    onSettingsChanged(callback: (settings: DesktopSettings) => void): () => void;
  };
}
