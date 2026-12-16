import { handleProxy } from "./proxy.js";

export default {
  async fetch(request, env) {
    const proxied = await handleProxy(request);
    if (proxied) return proxied;
    return env.ASSETS.fetch(request);
  },
};
