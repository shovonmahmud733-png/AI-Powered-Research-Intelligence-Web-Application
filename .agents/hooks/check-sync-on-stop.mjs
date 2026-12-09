import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');

let input = {};
try {
  const raw = fs.readFileSync(0, 'utf-8').trim();
  if (raw) input = JSON.parse(raw);
} catch {
  input = {};
}

// Never loop if a Stop hook already triggered continuation, or if turn ended due to error/cancellation
if (input.continuationActive === true || (input.terminationReason && input.terminationReason !== 'NO_TOOL_CALL')) {
  process.stdout.write(JSON.stringify({}));
  process.exit(0);
}

try {
  const status = execSync('git status --porcelain', {
    cwd: repoRoot,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();

  let ahead = 0;
  try {
    const aheadStr = execSync('git rev-list --count origin/main..HEAD', {
      cwd: repoRoot,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    ahead = parseInt(aheadStr, 10) || 0;
  } catch {
    ahead = 0;
  }

  if (status.length > 0 || ahead > 0) {
    const reasons = [];
    if (status.length > 0) reasons.push('uncommitted local changes');
    if (ahead > 0) reasons.push(`${ahead} unpushed commit(s) ahead of origin/main`);

    process.stdout.write(
      JSON.stringify({
        decision: 'continue',
        reason:
          `Persistent sync hook detected ${reasons.join(' and ')} in research-platform. ` +
          `If the coding task is complete and tests pass, update README.md if needed, run scripts/secret-guard.mjs, ` +
          `commit & push to origin/main, run scripts/verify-deployment.ps1, and output the PROJECT UPDATE REPORT. ` +
          `If changes are intentionally incomplete or blocked by failing tests/conflicts, briefly report that to the user.`,
      })
    );
    process.exit(0);
  }
} catch {
  // Never break agent termination if git is unavailable
}

process.stdout.write(JSON.stringify({}));
