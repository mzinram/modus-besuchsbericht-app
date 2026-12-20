/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AGENT_VERTRIEB_TOKEN_ENDPOINT?: string;
  readonly VITE_AGENT_VERTRIEB_M365_ID?: string;
  readonly VITE_AGENT_KUNDENWISSEN_TOKEN_ENDPOINT?: string;
  readonly VITE_AGENT_KUNDENWISSEN_M365_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
