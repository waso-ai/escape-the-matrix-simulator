/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional address of the co-op WebSocket server, e.g. wss://mein-server.onrender.com/ws */
  readonly VITE_WS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
