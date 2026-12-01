/// <reference types="vite/client" />

/** The settings Vite builds into the app, see frontend/README.md. */
interface ImportMetaEnv {
    /** Where the API is, e.g. "http://localhost:8000"; the app's own host if empty. */
    readonly VITE_API_URL?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
