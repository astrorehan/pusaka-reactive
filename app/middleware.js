// Vercel Routing Middleware. "/" is a real file (index.html), so a vercel.json rewrite cannot reach it; this serves
// docs.html there on the docs host instead, so link previews of docs.pusaka.space show the docs title and banner.
export const config = { matcher: '/' };

export default function middleware(request) {
  const url = new URL(request.url);
  if (url.hostname !== 'docs.pusaka.space') return new Response(null, { headers: { 'x-middleware-next': '1' } });
  return new Response(null, { headers: { 'x-middleware-rewrite': new URL('/docs.html', url).toString() } });
}
