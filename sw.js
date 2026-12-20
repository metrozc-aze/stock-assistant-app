// AI투자비서 아이폰 앱(PWA) 서비스 워커 — 12-21-g (앱 틀 v3 보완)
// 1) 앱 파일(이 폴더): 인터넷 먼저, 안 되면 저장본
// 2) 화면(action=html)·데이터(action=data)·차트(action=mock&op=bars|mbars|idx): 인터넷 먼저, 성공하면 휴대폰에 저장,
//    인터넷이 안 되면 마지막 저장본 + X-From-Cache·X-Cached-At 머리글 (대시보드가 "📴 저장해 둔 화면" 안내를 띄움)
// 저장본은 이 휴대폰 안에만 있음. 쓰기 요청(모의 담기 등)은 저장하지 않음.
const SHELL = 'aiapp-shell-v3', DATA = 'aiapp-data-v1';   // 앱 틀 v3: 주석 없는 화면도 인식·점검 정보·잘못된 화면 저장 안 함
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== DATA).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function stamp() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
async function dataFirst(req) {
  const cache = await caches.open(DATA);
  try {
    const r = await fetch(req);
    if (r.ok) {
      const body = await r.clone().blob();
      // 화면(action=html)은 진짜 대시보드일 때만 저장 (주인 확인·옛 버전 화면이 저장돼 계속 나오는 일 방지)
      if (/action=html/.test(req.url) && !/UI_VERSION\s*=/.test(await body.text())) return r;
      await cache.put(req, new Response(body, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'text/plain', 'X-Cached-At': stamp() } }));
    }
    return r;
  } catch (err) {
    const hit = await cache.match(req);
    if (!hit) throw err;
    const h = new Headers(hit.headers); h.set('X-From-Cache', '1');
    return new Response(await hit.blob(), { headers: h });
  }
}
async function shellFirst(req) {
  try {
    const r = await fetch(req);
    if (r.ok) { const c = await caches.open(SHELL); await c.put(req, r.clone()); }
    return r;
  } catch (err) {
    return (await caches.match(req, { ignoreSearch: true })) || (await caches.match('index.html')) || Response.error();
  }
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url), a = u.searchParams.get('action'), op = u.searchParams.get('op') || '';
  if (a === 'html' || a === 'data' || (a === 'mock' && /^(bars|mbars|idx)$/.test(op))) return e.respondWith(dataFirst(req));
  if (u.origin === self.location.origin) return e.respondWith(shellFirst(req));
});
