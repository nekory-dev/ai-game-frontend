// PWA 서비스 워커: 정적 파일 캐시, 페이지 이동은 네트워크 우선 (오프라인 시에만 마지막 index.html 사용).
// 캐시 버전 v2: index.html 을 캐시 우선으로 서빙하지 않음. v1 은 처음 저장한 index.html 을 계속 서빙해
// 새 배포(새 에셋 이름, 아이콘 등 새 head 태그)가 재방문자에게 반영되지 않았음.
const CACHE_NAME = 'aigame-cache-v1';
const urlsToCache = [
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png'
];

// 설치 시 기본 파일 사전 캐시
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  // 같은 origin 의 GET 만 처리. API(쿠키, POST/PUT/DELETE)와 타 origin 은 네트워크로 직행.
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    // 네트워크 우선 (최신 페이지 우선), 마지막 정상 사본은 오프라인 대체용
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // 정적 파일은 캐시 우선
  // 네트워크 실패(요청 취소, 확장 프로그램 차단 등)는 처리되지 않은 예외로 두지 않고 실패한 주소를 남긴 뒤 오류 응답으로 돌려준다
  event.respondWith(
    caches.match(request)
      .then(cached => cached || fetch(request))
      .catch(() => {
        console.warn('[service-worker] 요청 실패:', request.url);
        return Response.error();
      })
  );
});

// 활성화 시 이전 버전 캐시 삭제
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});
