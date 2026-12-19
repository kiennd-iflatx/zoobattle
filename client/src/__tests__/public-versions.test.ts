// A fixed-name public file named by the page gets ?v=<hash> (client/public-versions.ts), so a CDN cache cannot keep an old one.
import { versionPublicRefs, withVersion } from '../../public-versions';

const hashes: Record<string, string> = { 'load-bar.js': 'aaaaaa', 'manifest.webmanifest': 'bbbbbb', 'favicon.ico': 'cccccc' };
const run = (html: string, unknown: string[] = []) => versionPublicRefs(html, r => hashes[r], { skip: r => r.startsWith('src/') || r.startsWith('socket.io/'), onUnknown: r => unknown.push(r) });

describe('public file versions', () => {
  test('script and link get the hash, relative or absolute', () => {
    expect(run('<script defer src="load-bar.js"></script>')).toBe('<script defer src="load-bar.js?v=aaaaaa"></script>');
    expect(run('<link rel="manifest" href="/manifest.webmanifest">')).toBe('<link rel="manifest" href="/manifest.webmanifest?v=bbbbbb">');
    expect(run('<link rel="manifest" href="./manifest.webmanifest">')).toContain('./manifest.webmanifest?v=bbbbbb');
  });
  test('an older hand-written v is replaced, other query parts stay', () => {
    expect(run('<link rel="icon" href="/favicon.ico?v=3" sizes="16x16">')).toBe('<link rel="icon" href="/favicon.ico?v=cccccc" sizes="16x16">');
    expect(withVersion('/x.js?a=1&v=2&b=3#h', 'zz')).toBe('/x.js?a=1&b=3&v=zz#h');
  });
  test('other sites, sources and the server are left alone', () => {
    const html = '<script src="https://sdk.example.com/a.js"></script><script src="//cdn/x.js"></script><script type="module" src="src/boot.ts"></script><script src="/socket.io/socket.io.js"></script>';
    const seen: string[] = [];
    expect(run(html, seen)).toBe(html);
    expect(seen).toEqual([]);
  });
  test('an unknown file is left as written and reported, never ?v=undefined', () => {
    const seen: string[] = [];
    const out = run('<script src="gone.js"></script>', seen);
    expect(out).toBe('<script src="gone.js"></script>');
    expect(seen).toEqual(['gone.js']);
  });
});
