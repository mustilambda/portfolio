export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/analyze") {
      if (request.method !== "POST") return new Response("Method not allowed", {status: 405});
      return fetch("https://portfolio-mustansar.vercel.app/api/analyze", {
        method: "POST", headers: {"Content-Type": "application/json"}, body: request.body
      });
    }
    const redirects = {
      "/content-management.html": "/guides.html#writer-guides",
      "/writer-guide-community-promotion.html": "/reddit-strategy.html#community-promotion"
    };
    if (redirects[url.pathname]) return Response.redirect(new URL(redirects[url.pathname], url), 308);
    return env.ASSETS.fetch(request);
  }
};
