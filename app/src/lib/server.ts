/** Base URL of the Cloudflare Worker API, e.g. https://wb-bustime.yourname.workers.dev */
const raw = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');

/** True when the app is connected to a real backend (otherwise built-in demo data is used). */
export const isConfigured = /^https?:\/\//.test(raw);
export const API_URL = raw;
