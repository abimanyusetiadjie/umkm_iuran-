/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_APP_NAME?: string;
  readonly VITE_KELURAHAN_NAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Window {
  __UMKM_PREFETCH__?: {
    businesses?: Promise<unknown[] | null>;
    categories?: Promise<unknown[] | null>;
  };
}
