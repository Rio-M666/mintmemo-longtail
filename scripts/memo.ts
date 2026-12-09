import nextEnv from '@next/env';
import { EXAMPLE_MINT } from '../lib/demo.ts';
import { lookup } from '../lib/report.ts';
import { LookupError } from '../lib/providers.ts';

nextEnv.loadEnvConfig(process.cwd());

const args = process.argv.slice(2);
const demo = args.includes('--demo');
const input = args.filter(arg => arg !== '--demo').join(' ');

if (args.includes('--help') || args.includes('-h')) {
  console.log('Usage: npm run --silent memo -- <mint-or-ticker> [--demo]');
} else if (!input && !demo) {
  console.error('Usage: npm run --silent memo -- <mint-or-ticker> [--demo]');
  process.exitCode = 1;
} else {
  try {
    const result = await lookup(input || EXAMPLE_MINT, demo);
    if (result.kind === 'matches') {
      console.error(`Multiple Solana mints matched via ${result.source.endpoint} (${result.source.fetchedAt}). Choose a mint:\n`);
      for (const match of result.matches) console.error(`${match.symbol} · ${match.name} · ${match.mint}`);
      process.exitCode = 2;
    } else {
      process.stdout.write(result.report.memo);
    }
  } catch (error) {
    console.error(error instanceof LookupError ? error.message : 'Unable to prepare the report. Try again shortly.');
    process.exitCode = 1;
  }
}
