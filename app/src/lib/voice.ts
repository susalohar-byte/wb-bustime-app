import { requireOptionalNativeModule } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';

// On-device voice search (modules/bus-voice: tinyasr's Bengali model). Android only; elsewhere `voice` is null.
interface BusVoice {
  isModelReady(): Promise<boolean>;
  downloadModel(): Promise<boolean>;
  deleteModel(): Promise<boolean>;
  start(names: string): Promise<boolean>;
  stop(): Promise<boolean>;
  release(): Promise<boolean>;
  addListener<T>(event: string, cb: (e: T) => void): { remove(): void };
}

export const voice: BusVoice | null = Platform.OS === 'android' ? requireOptionalNativeModule<BusVoice>('BusVoice') : null;

/** Size of the one-time download, in MB (the Bengali model and the speech detector, gzipped). */
export const VOICE_MODEL_MB = 38;

export async function askMic(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const p = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  if (await PermissionsAndroid.check(p)) return true;
  return (await PermissionsAndroid.request(p)) === PermissionsAndroid.RESULTS.GRANTED;
}
