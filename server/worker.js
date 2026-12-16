import { handleProxy } from "./proxy.js";
import { handleFreeAi } from "./freeAi.js";

export default {
  async fetch(request, env) {
    const ai = await handleFreeAi(request, env);
    if (ai) return ai;
    const proxied = await handleProxy(request);
    if (proxied) return proxied;
    return env.ASSETS.fetch(request);
  },
};
