# Gene development guide for Sam, Josh and AI agents

Read this before editing. Sam uses Codex; Josh uses Claude. Both can work on either repository. Treat the current request as the scope of work, not permission to deploy. Keep this guide current through a pull request (PR).

## Start each task from GitHub main

- Frontend: `samotto/gene-frontend` (public). On Sam's Mac use `frontend-main/`. The older `frontend/` checkout has local Josh work. Don't overwrite it. The old Josh branch is historical, not the publishing source.
- Backend: `samotto/gene-backend` (private), in `backend/`. Never copy private code, data, logs or configuration into the public repo.
- Check `git remote -v`, `git status -sb`, `git worktree list` and `gh auth status`. Use the operator's own account. If the checkout is dirty, use a separate worktree. Don't stash, reset, clean or stage someone else's changes.
- Fetch `git fetch origin main`. Start a unique task branch from `origin/main`, e.g. `git switch -c sam/person-editor origin/main` or `git switch -c josh/tree-spacing origin/main`. For a separate checkout use `git worktree add -b josh/tree-spacing ../gene-tree-spacing origin/main`. Don't share an active branch.
- Check open PRs with `gh pr list`. If both people need the same files, agree on merge order and incorporate the first change before finishing the second. For API changes, keep old clients working and coordinate separate PRs. Deploy compatible backend changes before merging a dependent frontend.

## Develop safely

Use fictional records. Never commit passwords, tokens, .env files, databases, family records, private screenshots, uploads or local ZIPs. Don't use production for write tests. A separate UI does not mean a separate database.

**Frontend** — Node 22, Vue, TypeScript, Vite. Run `npm ci`, then `npm run dev`. Use http://127.0.0.1:5173/joshtest/ for the fictional tree. Avoid a production VITE_API_URL override. The homepage code lives in joshtest/; src/ contains shared API and model code. Preserve the centered person and scrollable generations unless asked otherwise. The father's side spreads left and the mother's side right. Siblings sit just left of the selected person, partners just right with their family beyond. This replaces the old "blood left, marriage right" rule, so don't restore it.

Run `npm run build:site`, then `npm test` (the first time, `npx playwright install chromium`). The tests in `tests/` open the fictional family in a browser at computer and phone size and check saving, stories, invites and texted questions. They refuse every request that leaves your machine, so they cannot reach a real family. When you change one of those flows, change its test in the same PR. Check the affected interactions and the GitHub build and Tests checks. The live [homepage](https://gene.overturegroup.com/) uses real data. [Josh's test page](https://gene.overturegroup.com/joshtest/) is fictional, not a preview of an unmerged branch.

**Backend** — Python 3.11, FastAPI, PostgreSQL. Use a dedicated virtual environment, install `python -m pip install -r requirements.txt`, then run `DATABASE_URL='sqlite:///:memory:' python -m pytest -q`. Use local-only storage and test credentials. Never run migrations or seed scripts against production for testing.

## Pull requests and publishing

1. Review `git diff --check` and `git status -sb`. Stage only named files with `git add -- path/to/file`. Check `git diff --cached`, commit and push the task branch with `git push -u origin HEAD`.
2. Open a PR against main with `gh pr create --base main`. Describe the change, tests, risks and rollout order. Link related PRs. Never push directly to main or force-push.
3. Check `gh pr checks` and verify the latest commit passed. If main moved, integrate it and rerun checks. No mutual approval is required. Either person can merge their own work. Agents should merge only when asked to merge or publish. Verify the PR head before merging.
4. Frontend main requires a PR and passing build. Every merge publishes the homepage and test tree through GitHub Pages, even documentation changes. Check the deployment and affected URLs. Don't pin a separate Josh commit.
5. Backend main is not protected under the current private repository plan. Follow the same PR process voluntarily. Require the test check to pass. Merging never deploys the backend.

## Manual production backend release

Only on Sam's explicit deployment request. Keep Railway disconnected from GitHub and PR deployments off. Never upload a working directory, feature branch or local database. Don't add automatic deployment workflows.

On Sam's Mac, from backend/, use the trusted local script outside the repositories: `bash ../deploy-gene-main.sh` for a dry run. Check the GitHub main SHA, successful main tests for that SHA, Railway identity and gene / production / gene target. Review changes since the last release, especially migrations and startup seeding. If the script is missing, stop and coordinate with Sam.

For the authorized release only, run `bash ../deploy-gene-main.sh --deploy FULL_VERIFIED_SHA`. It checks main again and uploads a clean archive. Record the returned deployment ID. Poll that exact deployment until SUCCESS, then verify https://api-gene.overturegroup.com/health returns status ok. If stuck or failed, report the status and investigate before retrying. Don't change Postgres or hosting settings as part of a routine release.

## Handoff

Report repository, branch, PR link, commit, checks, merge and deployment status separately. Mention remaining work and any changes the other person needs to pull. Never include credentials.
