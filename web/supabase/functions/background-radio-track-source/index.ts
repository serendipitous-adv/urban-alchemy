// Resolves an approved Free Music Archive track page to its current CDN MP3 URL.
// Deployment is automated by .github/workflows/deploy-background-radio-function.yml.
// The source is deliberately allowlisted to the artist and album curated for this station.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }

  let sourceUrl: URL;
  try {
    const body = await request.json();
    sourceUrl = new URL(body?.source_url);
  } catch {
    return Response.json({ error: "A valid source_url is required." }, { status: 400, headers: corsHeaders });
  }

  if (
    sourceUrl.protocol !== "https:" ||
    sourceUrl.hostname !== "freemusicarchive.org" ||
    !sourceUrl.pathname.startsWith("/music/holiznacc0/")
  ) {
    return Response.json({ error: "Track source is not in the approved catalog." }, { status: 400, headers: corsHeaders });
  }

  try {
    const response = await fetch(sourceUrl.toString(), {
      headers: { "User-Agent": "UrbanAlchemyBackgroundRadio/1.0" },
      redirect: "follow",
    });
    if (!response.ok) {
      return Response.json({ error: "The music source is temporarily unavailable." }, { status: 502, headers: corsHeaders });
    }

    const html = await response.text();
    if (!/CC0 1[.]0 Universal/i.test(html)) {
      return Response.json({ error: "The individual track page does not confirm CC0 1.0 rights." }, { status: 403, headers: corsHeaders });
    }
    const match = html.match(/fileUrl\s*["']?\s*[:=]\s*["']([^"']+)/i);
    if (!match?.[1]) {
      return Response.json({ error: "The source did not provide a playable audio file." }, { status: 502, headers: corsHeaders });
    }

    const candidate = match[1].replace(/\\u0026/g, "&").replace(/\\\//g, "/");
    const audioUrl = new URL(candidate);
    if (audioUrl.protocol !== "https:" || audioUrl.hostname !== "files.freemusicarchive.org") {
      return Response.json({ error: "The source returned an unapproved audio host." }, { status: 502, headers: corsHeaders });
    }

    return Response.json(
      { audio_url: audioUrl.toString() },
      { headers: { ...corsHeaders, "Cache-Control": "public, max-age=3600" } },
    );
  } catch {
    return Response.json({ error: "Unable to resolve the music source." }, { status: 502, headers: corsHeaders });
  }
});
