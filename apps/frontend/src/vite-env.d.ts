/// <reference types="vite/client" />

/** Commit du build, injecté par Vite. */
declare const __BUILD_ID__: string;

interface ImportMetaEnv {
  /** URL publique de l'API, sans slash final (voir .env.example). */
  readonly VITE_API_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
