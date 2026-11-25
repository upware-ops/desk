import type { APIRoute } from "astro";

import { buildDeskProjectFileJsonSchema } from "@desk/shared/deskProjectFile";

export const GET: APIRoute = () =>
  new Response(`${JSON.stringify(buildDeskProjectFileJsonSchema(), null, 2)}\n`, {
    headers: { "Content-Type": "application/json" },
  });
