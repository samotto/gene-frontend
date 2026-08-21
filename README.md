# Gene frontend

Vue 3, TypeScript, Vite, Vuetify, Pinia, and Vue Router frontend for Gene.

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:5173. The current application uses local mock authentication and genealogy data; no backend is required.

## Mock login

Use `test@genefront.local` / `password123`, or any non-empty username and password. Authentication is stored locally for development only.

## Backend integration points

- `src/api/auth.ts` contains mock authentication.
- `src/api/data.ts` returns `src/mock/data.json`.
- `src/api/http.ts` is configured for the future Python API through `VITE_API_URL`.
