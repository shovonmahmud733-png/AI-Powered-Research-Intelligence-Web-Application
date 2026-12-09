import { execSync } from 'child_process';
import fs from 'fs';

const FORBIDDEN_PATH_PATTERNS = [
  /(^|\/)\.env($|\.(?!example$).*)/i,
  /\.sqlite($|-wal$|-shm$)/i,
  /\.sqlite3$/i,
  /^data\/.*\.db$/i,
  /\.pem$/i,
  /\.key$/i,
  /credentials.*\.json$/i,
  /\.secret$/i,
  /^(uploads|private-uploads|data\/uploads)\//i,
];

const SECRET_CONTENT_PATTERNS = [
  { name: 'OpenAI API key', regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/ },
  { name: 'Anthropic API key', regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { name: 'GitHub Personal Access Token', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/ },
  { name: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Private Key Block', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
];

const SKIP_CONTENT_SCAN_PATHS = [
  /^package-lock\.json$/,
  /^tests\//,
  /^scripts\/secret-guard\.mjs$/,
];

function getStagedFiles() {
  const out = execSync('git diff --cached --name-only --diff-filter=ACMR', {
    encoding: 'utf-8',
  }).trim();
  return out ? out.split(/\r?\n/).filter(Boolean) : [];
}

const staged = getStagedFiles();
const violations = [];

for (const file of staged) {
  const normalized = file.replace(/\\/g, '/');

  for (const pattern of FORBIDDEN_PATH_PATTERNS) {
    if (pattern.test(normalized)) {
      violations.push(`Forbidden file path staged: ${normalized}`);
    }
  }

  if (SKIP_CONTENT_SCAN_PATHS.some((p) => p.test(normalized))) {
    continue;
  }

  if (fs.existsSync(file) && fs.statSync(file).isFile()) {
    const stat = fs.statSync(file);
    if (stat.size > 2 * 1024 * 1024) continue;
    const content = fs.readFileSync(file, 'utf-8');
    for (const rule of SECRET_CONTENT_PATTERNS) {
      if (rule.regex.test(content)) {
        violations.push(`Potential ${rule.name} detected in staged file: ${normalized}`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error('\n[SECRET-GUARD] Commit blocked to protect sensitive data:');
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  console.error('\nUnstage sensitive files or move credentials to server-side environment variables.\n');
  process.exit(1);
}

console.log(`[SECRET-GUARD] Passed (${staged.length} staged files checked, 0 secrets/forbidden files).`);
