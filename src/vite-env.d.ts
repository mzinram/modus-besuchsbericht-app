/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AGENT_MOVI_TOKEN_ENDPOINT?: string;
  readonly VITE_AGENT_MOVI_M365_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
