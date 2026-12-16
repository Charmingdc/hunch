import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { handleProxy } from "./server/proxy.js";

function proxyMiddleware() {
  // Connect middleware types are not installed; req and res are Node request/response objects.
  return async (req: any, res: any, next: () => void) => {
    if (!req.url?.startsWith("/api/proxy")) return next();
    const chunks: Uint8Array[] = [];
    if (req.method && req.method !== "GET" && req.method !== "HEAD") {
      for await (const chunk of req) chunks.push(new Uint8Array(chunk as ArrayBuffer));
    }
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === "string") headers.set(key, value);
      else if (Array.isArray(value)) headers.set(key, value.join(", "));
    }
    let body: Uint8Array | undefined;
    if (chunks.length) {
      body = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
      let offset = 0;
      for (const c of chunks) {
        body.set(c, offset);
        offset += c.length;
      }
    }
    const request = new Request(new URL(req.url, "http://localhost"), {
      method: req.method,
      headers,
      body: body as BodyInit | undefined,
    });
    const response = await handleProxy(request);
    if (!response) return next();
    res.statusCode = response.status;
    response.headers.forEach((value: string, key: string) => res.setHeader(key, value));
    res.end(new Uint8Array(await response.arrayBuffer()));
  };
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: "hunch-proxy",
      configureServer(server) {
        server.middlewares.use(proxyMiddleware());
      },
      configurePreviewServer(server) {
        server.middlewares.use(proxyMiddleware());
      },
    },
  ],
  server: { host: "0.0.0.0", port: 3000 },
  preview: { host: "0.0.0.0", port: 3000 },
});
