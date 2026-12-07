import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { build } from 'esbuild';

const testsDir = resolve('tests');
const testFiles = readdirSync(testsDir)
  .filter((file) => file.endsWith('.test.ts'))
  .sort()
  .map((file) => join(testsDir, file));

const tempDir = mkdtempSync(join(tmpdir(), 'durian-farm-web-tests-'));

try {
  const outFiles = [];

  for (const entryPoint of testFiles) {
    const outFile = join(tempDir, basename(entryPoint).replace(/\.ts$/, '.mjs'));
    await build({
      entryPoints: [entryPoint],
      outfile: outFile,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      external: ['node:*'],
    });
    outFiles.push(outFile);
  }

  const result = spawnSync(process.execPath, ['--test', ...outFiles], {
    stdio: 'inherit',
  });

  process.exitCode = result.status ?? 1;
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
{
  anjay mabar profesional coy 
}
