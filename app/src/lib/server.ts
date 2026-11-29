import { Platform } from 'react-native';

/**
 * Base URL of the Cloudflare Worker API, e.g. https://wb-bustime.yourname.workers.dev
 * The website build uses the special value "same-origin" (the site and API share a domain).
 */
const env = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');

function resolve(): string {
  if (env === 'same-origin') {
    return Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : '';
  }
  return env;
}

export const API_URL = resolve();

/** True when the app is connected to a real backend (otherwise built-in demo data is used). */
export const isConfigured = /^https?:\/\//.test(API_URL);
