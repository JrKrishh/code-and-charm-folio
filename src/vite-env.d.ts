/// <reference types="vite/client" />

interface Window {
  /** Set by the script in index.html's <head>, before anything else runs: may this browser have the desk at all. */
  __deskOk?: boolean;
  /** Set there too: this visit shows the desk (public/desk), so the React app is not started. */
  __deskOn?: boolean;
  /** Set in main.tsx on the desk: saves a contact message. The desk's own script (public/desk/main.js) calls it. */
  __deskSend?: (message: { name: string; email: string; message: string }) => Promise<void>;
}
