import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Only report paths and categories, never the matching secret or source line.
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
  encoding: 'utf8',
}).trim();
const files = execFileSync('git', ['ls-files', '--cached', '-z'], {
  cwd: root,
  encoding: 'utf8',
})
  .split('\0')
  .filter(Boolean);
const tracked = new Set(files);
const failures = [];
const privatePath =
  /^(?:(?:handoff|\.deployment-handoff|\.review-smoke|\.secrets|\.vercel|demo|recovery|recovered-config|recovered-data|config|data|backups)\/|(?:subweave|clash|clash_config|compose\.recovered)\.yaml$)/i;
const privateFile =
  /(?:^|\/)(?:\.env(?:\..*)?|id_rsa.*|id_ed25519.*)$|\.(?:swbk|key|pem|p12|pfx|sqlite(?:3)?(?:-shm|-wal)?|db(?:-shm|-wal)?)$/i;
const credentialPatterns = [
  ['private-key', /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/],
  [
    'github-token',
    /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/,
  ],
  ['aws-access-key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
];

for (const file of files) {
  if (
    privatePath.test(file) ||
    /\.(?:token|pepper)$/i.test(file) ||
    (privateFile.test(file) && path.basename(file) !== '.env.example')
  ) {
    failures.push(`${file}: protected-path`);
  }
  let content;
  try {
    content = readFileSync(path.join(root, file));
  } catch {
    failures.push(
      `${file}: tracked-file-missing (stage intentional deletions first)`,
    );
    continue;
  }
  if (content.includes(0)) continue;
  const source = content.toString('utf8');
  for (const [category, pattern] of credentialPatterns) {
    if (pattern.test(source)) failures.push(`${file}: ${category}`);
  }
  if (!file.endsWith('.md')) continue;
  const markdown = source.replace(
    /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm,
    '',
  );
  for (const match of markdown.matchAll(
    /\[[^\]\n]*\]\((<[^>]+>|[^\s)]+)(?:\s+"[^"]*")?\)/g,
  )) {
    const target = match[1].replace(/^<|>$/g, '');
    if (/^(?:[a-z][a-z\d+.-]*:|#|\/\/)/i.test(target)) continue;
    let decoded;
    try {
      decoded = decodeURIComponent(target.split('#')[0]);
    } catch {
      failures.push(`${file}: invalid-link-encoding`);
      continue;
    }
    if (!decoded) continue;
    const destination = path.posix.normalize(
      path.posix.join(path.posix.dirname(file), decoded),
    );
    if (!tracked.has(destination))
      failures.push(`${file}: untracked-or-missing-link (${destination})`);
  }
}

if (failures.length) {
  console.error(
    'Repository hygiene check failed:\n' + [...new Set(failures)].join('\n'),
  );
  process.exitCode = 1;
} else {
  console.log(
    `Repository hygiene passed: ${files.length} tracked files; history not inspected.`,
  );
}
