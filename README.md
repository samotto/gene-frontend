# Gene frontend

Run `npm ci` and `npm run dev`. Use http://127.0.0.1:5173/joshtest/ for fictional data. The root page uses the local API on port 8000 unless VITE_API_URL is set.

Run `npm run build` for the production site. Run `BRANCH=josh npm run build:branch` (or `BRANCH=sam`) for a branch preview: `dist/josh` is served at `/josh/`, with the real family there and the fictional one at `/josh/test/`. See [AGENTS.md](AGENTS.md) for the development process.
