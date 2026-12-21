/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AGENT_MOVI_TOKEN_ENDPOINT?: string;
  readonly VITE_AGENT_MOVI_M365_ID?: string;
  readonly VITE_AZURE_MAPS_KEY?: string;
  readonly VITE_AZURE_MAPS_GEO?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
