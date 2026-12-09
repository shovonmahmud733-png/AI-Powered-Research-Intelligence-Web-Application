<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# Persistent Project Workflow: Automated GitHub Sync, README Maintenance & Live Deployment

This repository (`AI-Powered Research Intelligence Platform`) has a mandatory, persistent synchronization and deployment policy that applies across every session and IDE restart.

- **GitHub Repository:** `https://github.com/shovonmahmud733-png/AI-Powered-Research-Intelligence-Web-Application`
- **Remote / Branch:** `origin` / `main`
- **Hosting Provider:** Vercel (auto-deploys from `main`)
- **Production Alias:** `https://ai-powered-research-intelligence-we.vercel.app`

## Mandatory Post-Task Pipeline

Whenever a coding, configuration, or documentation task is **completed** in this repository (do not trigger mid-task if changes are incomplete or failing):

1. **Validate First**:
   - Run `npx tsc --noEmit`
   - Run `npm test` (all Vitest suites must pass)
   - Run `npm run build` (must succeed with exit code `0`)
   - If any test or build fails, **DO NOT COMMIT OR PUSH**. Fix the issue or report the failure.
2. **Maintain `README.md`**:
   - If features, routes, APIs, env vars, dependencies, or architecture changed, update `README.md` accurately before committing. Never expose secrets or document unimplemented features.
3. **Sync Safely & Guard Secrets**:
   - Run `git fetch origin` and confirm `main` is not behind/diverged. If merge conflicts exist, **STOP and ask the user** before resolving.
   - Review `git status` and `git diff`. Never stage `.env`, `.env.*` (except `.env.example`), API keys, credentials, local SQLite files (`data/*.sqlite*`), build artifacts, or private uploads.
   - Run `node scripts/secret-guard.mjs` before committing.
   - Stage only appropriate files, create a descriptive commit message, and push to `origin main` (**NEVER use `--force` / force push**).
   - Do not wait for the user to manually ask for routine commits/pushes once a task is complete and verified.
4. **Verify Live Vercel Deployment**:
   - Run `powershell -ExecutionPolicy Bypass -File scripts/verify-deployment.ps1` after pushing.
   - Wait for the GitHub/Vercel deployment matching the newly pushed commit SHA to reach `success` and confirm HTTP `200` on the live URL.
   - Never report an outdated deployment as the latest deployment. If deployment fails, inspect and report honestly.
5. **Emit the Standard Update Report**:

Always end every completed project update with this exact summary block:

```markdown
**PROJECT UPDATE REPORT**

- Project: AI-Powered Research Intelligence Platform
- Update Summary: <Brief description of changes>
- GitHub Repository: https://github.com/shovonmahmud733-png/AI-Powered-Research-Intelligence-Web-Application
- Branch: main
- Latest Commit: <Commit Hash>
- GitHub Push: Successful / Failed
- README Update: Completed / Not Required
- Deployment Status: Successful / Failed / Pending
- Latest Live Website: <Verified Live URL>
```
