import { lookup } from '../../../lib/report.ts';
import { LookupError } from '../../../lib/providers.ts';

const headers = { 'Cache-Control': 'no-store' };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    return Response.json(await lookup(params.get('q') ?? '', params.get('demo') === '1'), { headers });
  } catch (error) {
    const message = error instanceof LookupError ? error.message : 'Unable to prepare the report. Try again shortly.';
    const status = error instanceof LookupError ? error.status : 500;
    return Response.json({ error: message }, { status, headers });
  }
}
