/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address of the Node.js API. Without it the app runs as a demo and sends nothing. */
  readonly VITE_API_URL?: string;
}
