import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import type { AndroidStateBridge } from '../data/android-store.ts';

export interface VoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
}

interface AndroidBridge extends AndroidStateBridge {
  openDocument(options: { kind: 'csv' | 'json' }): Promise<{ text: string } | { canceled: true }>;
  saveDocument(options: { name: string; text: string; mime: string }): Promise<{ canceled: boolean }>;
  listVoices(): Promise<{ voices: VoiceOption[] }>;
  speak(options: { text: string; voice: string }): Promise<void>;
  stopSpeech(): Promise<void>;
  openSpeechSettings(): Promise<void>;
}

export const isAndroid = Capacitor.getPlatform() === 'android' && Capacitor.isNativePlatform();
export const android = registerPlugin<AndroidBridge>('NhoTu');

export async function watchAndroid(onActive: (active: boolean) => void, onBack: () => void) {
  await App.addListener('appStateChange', ({ isActive }) => onActive(isActive));
  await App.addListener('backButton', onBack);
  onActive((await App.getState()).isActive);
}

export function minimizeAndroid() {
  return App.minimizeApp();
}
