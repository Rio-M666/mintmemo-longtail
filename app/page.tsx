import { EXAMPLE_MINT } from '../lib/demo.ts';
import { LookupError, settings } from '../lib/providers.ts';
import { lookup } from '../lib/report.ts';
import Dashboard from './dashboard.tsx';

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[]; demo?: string }> }) {
  const params = await searchParams;
  const mode = settings().mode;
  const query = typeof params.q === 'string' ? params.q : '';
  const example = params.demo === '1' || (!query && mode === 'demo');
  try {
    const initial = query || example ? await lookup(query || EXAMPLE_MINT, example) : null;
    return <Dashboard mode={mode} initial={initial} initialQuery={query} />;
  } catch (error) {
    return <Dashboard mode={mode} initial={null} initialQuery={query}
      initialError={error instanceof LookupError ? error.message : 'Unable to prepare the report. Try again shortly.'} />;
  }
}
