import { buildLlmsRecentTxt } from '../lib/llms';

export async function GET() {
  return new Response(await buildLlmsRecentTxt(), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
