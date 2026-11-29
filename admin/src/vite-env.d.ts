/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Worker API (optional; default same-origin). */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
