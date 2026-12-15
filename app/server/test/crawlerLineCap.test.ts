import { Readable } from 'node:stream';
import { createInterface } from 'node:readline';
import { describe, expect, it } from 'vitest';
import { LineCap, OVERLONG_LINE } from '../src/services/crawlers/ingest';

// AUDIT B-2 (2026-12-12): one huge line in a log file crashed the API inside readline. LineCap cuts the stream into lines of at most
// maxLine bytes (a longer one becomes OVERLONG_LINE) and stops after maxRead bytes.
const linesOf = async (chunks: Buffer[], maxLine: number, maxRead = Infinity) => {
  const cap = new LineCap(maxLine, maxRead);
  const out: string[] = [];
  for await (const l of createInterface({ input: Readable.from(chunks).pipe(cap), crlfDelay: Infinity })) out.push(l);
  return { out, capped: cap.capped };
};

describe('LineCap', () => {
  it('passes normal lines through, across chunk borders, CRLF and a last line without a newline', async () => {
    const { out } = await linesOf([Buffer.from('ab'), Buffer.from('c\r\nde'), Buffer.from('f\n\nlast')], 16);
    expect(out).toEqual(['abc', 'def', '', 'last']);
  });

  it('turns a line over the limit into one marker and keeps the next lines', async () => {
    const { out } = await linesOf([Buffer.from('ok\n' + 'x'.repeat(10)), Buffer.from('y'.repeat(10) + '\nafter\n' + 'z'.repeat(40))], 16);
    expect(out).toEqual(['ok', OVERLONG_LINE, 'after', OVERLONG_LINE]);
  });

  it('a line exactly at the limit is kept; multi-byte characters are not split', async () => {
    const { out } = await linesOf([Buffer.from('é'.repeat(8) + '\n')], 16);
    expect(out).toEqual(['é'.repeat(8)]);
  });

  it('stops after maxRead bytes and says so', async () => {
    const { out, capped } = await linesOf([Buffer.from('a\nb\nc\nd\n')], 16, 5);
    expect(capped).toBe(true);
    expect(out).toEqual(['a', 'b']);
  });

  it('a 64 MB line with no newline never builds a string of that size', async () => {
    const mb = Buffer.alloc(1024 * 1024, 0x61);
    const t = Date.now();
    const { out } = await linesOf([...Array.from({ length: 64 }, () => mb), Buffer.from('\nfine\n')], 64 * 1024);
    expect(out).toEqual([OVERLONG_LINE, 'fine']);
    expect(Date.now() - t).toBeLessThan(5000);
  });
});

// Review of the B-2 fix (2026-12-12): a log drain in JSON format (Vercel's) sends a whole batch as one JSON array on one line, so the
// line limit must hold a batch, or every request in it was dropped as one malformed line. It stays bounded (a few MB, never the push).
describe('the line limit and one-line JSON drain batches', () => {
  it('passes a one-line batch of 1,500 drain entries whole', async () => {
    const { CRAWLER_LIMITS } = await import('@seo/shared');
    const entry = (i: number) => ({
      id: `log_${i}`, timestamp: 1792044000000 + i, source: 'edge', projectId: 'prj_example', deploymentId: 'dpl_example', host: 'www.example.com',
      path: `/blog/post-${i}`, statusCode: 200, requestId: `req_${i}`,
      proxy: { timestamp: 1792044000000 + i, method: 'GET', scheme: 'https', host: 'www.example.com', path: `/blog/post-${i}`, statusCode: 200, clientIp: '66.249.66.1', userAgent: ['Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)'], referer: '', region: 'iad1' },
    });
    const line = JSON.stringify(Array.from({ length: 1500 }, (_, i) => entry(i)));
    expect(line.length).toBeGreaterThan(64 * 1024);
    const { out } = await linesOf([Buffer.from(line + '\nnext\n')], CRAWLER_LIMITS.maxLineBytes);
    expect(out[0]).not.toBe(OVERLONG_LINE);
    expect((JSON.parse(out[0]!) as unknown[]).length).toBe(1500);
    expect(out[1]).toBe('next');
    expect(CRAWLER_LIMITS.maxLineBytes).toBeLessThanOrEqual(8 * 1024 * 1024);
  });
});
