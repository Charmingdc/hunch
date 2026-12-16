import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { handleProxy } from "./server/proxy.js";
import { handleFreeAi, type FreeAiEnv } from "./server/freeAi.js";

function readBody(req: any): Promise<Uint8Array | undefined> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    req.on("data", (chunk: ArrayBuffer | Uint8Array) => chunks.push(new Uint8Array(chunk)));
    req.on("end", () => {
      if (!chunks.length) return resolve(undefined);
      const body = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
      let offset = 0;
      for (const c of chunks) {
        body.set(c, offset);
        offset += c.length;
      }
      resolve(body);
    });
    req.on("error", reject);
  });
}

function apiMiddleware(env: FreeAiEnv) {
  // Connect middleware types are not installed; req and res are Node request/response objects.
  return async (req: any, res: any, next: () => void) => {
    if (!req.url?.startsWith("/api/proxy") && !req.url?.startsWith("/api/ai")) return next();
    try {
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (typeof value === "string") headers.set(key, value);
        else if (Array.isArray(value)) headers.set(key, value.join(", "));
      }
      const body = req.method && req.method !== "GET" && req.method !== "HEAD" ? await readBody(req) : undefined;
      const request = new Request(new URL(req.url, "http://localhost"), {
        method: req.method,
        headers,
        body: body as BodyInit | undefined,
      });
      const response = (await handleFreeAi(request, env)) || (await handleProxy(request));
      if (!response) return next();
      res.statusCode = response.status;
      response.headers.forEach((value: string, key: string) => res.setHeader(key, value));
      res.end(new Uint8Array(await response.arrayBuffer()));
    } catch (err) {
      res.statusCode = 502;
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Server route failed." }));
    }
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const procEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const freeAiEnv: FreeAiEnv = {
    GROQ_API_KEY: env.GROQ_API_KEY || procEnv.GROQ_API_KEY,
    GROQ_MODEL: env.GROQ_MODEL || procEnv.GROQ_MODEL,
  };
  return {
    plugins: [
      react(),
      {
        name: "hunch-api",
        configureServer(server) {
          server.middlewares.use(apiMiddleware(freeAiEnv));
        },
        configurePreviewServer(server) {
          server.middlewares.use(apiMiddleware(freeAiEnv));
        },
      },
    ],
    server: { host: "0.0.0.0", port: 3000 },
    preview: { host: "0.0.0.0", port: 3000 },
  };
});
