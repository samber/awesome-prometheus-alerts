// Supabase Edge Function receiving rule files shared with
// `npx awesome-prometheus-alerts share`. Deployed as `shares`, it serves
// https://<project-ref>.supabase.co/functions/v1/shares, which is where the
// CLI posts when its server URL is https://<project-ref>.supabase.co/functions.

import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

import { loadConfig } from "../_shared/config.ts";
import { handle } from "../_shared/handler.ts";
import { RateLimiter } from "../_shared/rate_limit.ts";
import { SupabaseStore } from "../_shared/storage.ts";

const config = loadConfig(Deno.env.toObject());
// Module scope: shared by every request served by this function instance.
const rateLimiter = new RateLimiter(config.rateLimitRequests, config.rateLimitWindowMs);

export default {
  // Public endpoint: anonymous npx users have no Supabase key. This also
  // requires verify_jwt = false in supabase/config.toml.
  fetch: withSupabase({ auth: "none" }, (request, ctx) =>
    handle(request, {
      config,
      rateLimiter,
      // Admin client (secret key): the bucket is private and has no RLS
      // policy, so it is the only way in. It never leaves the function.
      store: new SupabaseStore(ctx.supabaseAdmin, config.bucket, config.prefix),
    })),
};
