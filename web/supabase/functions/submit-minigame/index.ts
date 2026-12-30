// Submit a validated player mini-game package as a draft GitHub PR.
 // Required Edge Function secrets:
 // SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
 // GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, GITHUB_APP_INSTALLATION_ID,
 // GITHUB_REPOSITORY, APP_ORIGIN.
 // No GitHub token or service-role key is ever returned to the browser.

const encoder = new TextEncoder();
const corsHeaders = (origin: string, allowedOrigin: string) => ({
  "Access-Control-Allow-Origin": origin === allowedOrigin ? origin : allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function encodeJson(value: unknown): string {
  return base64Url(encoder.encode(JSON.stringify(value)));
}
function derLength(length: number): Uint8Array {
  if (length < 128) return Uint8Array.of(length);
  const bytes: number[] = [];
  let remaining = length;
  while (remaining > 0) { bytes.unshift(remaining & 255); remaining >>>= 8; }
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}
function wrapRsaPkcs1AsPkcs8(pkcs1: Uint8Array): Uint8Array {
  const algorithm = Uint8Array.of(0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00);
  const octet = new Uint8Array([0x04, ...derLength(pkcs1.length), ...pkcs1]);
  const body = new Uint8Array([0x02, 0x01, 0x00, ...algorithm, ...octet]);
  return new Uint8Array([0x30, ...derLength(body.length), ...body]);
}
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}
function pemBytes(pem: string): Uint8Array {
  const isPkcs1 = pem.includes("-----BEGIN RSA PRIVATE KEY-----");
  const body = pem.replace(/-----BEGIN (?:RSA )?PRIVATE KEY-----|-----END (?:RSA )?PRIVATE KEY-----|\\s/g, "");
  const binary = atob(body);
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  return isPkcs1 ? wrapRsaPkcs1AsPkcs8(bytes) : bytes;
}
function slugOk(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}
function forbiddenSource(source: string): boolean {
  return [
    /\beval\s*\(/i, /\bnew\s+Function\s*\(/i,
    /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\b/,
    /\b(?:localStorage|sessionStorage|indexedDB)\b/,
    /\bdocument\s*\.\s*cookie\b/,
    /\b(?:importScripts|serviceWorker)\b/,
    /\bnavigator\s*\.\s*sendBeacon\b/,
    /\b(?:window\s*\.\s*(?:top|opener)|parent\s*\.)/,
    /\bimport\s*\(/,
  ].some(pattern => pattern.test(source));
}
function jsonResponse(status: number, body: unknown, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
}
async function githubRequest(token: string, path: string, init: RequestInit = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      "Accept": "application/vnd.github+json",
      "Authorization": `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text.slice(0, 500) }; }
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${data.message ?? "request failed"}`);
  return data;
}
async function supabaseRequest(url: string, key: string, bearer: string, path: string, init: RequestInit = {}) {
  const response = await fetch(`${url}${path}`, {
    ...init,
    headers: {
      "apikey": key,
      "Authorization": `Bearer ${bearer}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) throw new Error(`Supabase request ${response.status}: ${typeof data === "string" ? data : JSON.stringify(data)}`);
  return data;
}
async function serviceRequest(url: string, serviceKey: string, path: string, init: RequestInit = {}) {
  const response = await fetch(`${url}${path}`, {
    ...init,
    headers: {
      "apikey": serviceKey,
      "Authorization": `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      "Prefer": "return=minimal",
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Submission record request ${response.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : null;
}
async function createInstallationToken(appId: string, privateKey: string, installationId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encodeJson({ alg: "RS256", typ: "JWT" })}.${encodeJson({ iat: now - 30, exp: now + 540, iss: appId })}`;
  const key = await crypto.subtle.importKey(
    "pkcs8", toArrayBuffer(pemBytes(privateKey)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, toArrayBuffer(encoder.encode(unsigned))));
  const jwt = `${unsigned}.${base64Url(signature)}`;
  const response = await fetch(`https://api.github.com/app/installations/${installationId}/access_tokens`, {
    method: "POST",
    headers: { "Accept": "application/vnd.github+json", "Authorization": `Bearer ${jwt}`, "X-GitHub-Api-Version": "2022-11-28" },
  });
  const data = await response.json();
  if (!response.ok || !data.token) throw new Error(`Could not obtain GitHub installation token: ${data.message ?? response.status}`);
  return data.token;
}
function base64Utf8(value: string): string {
  const bytes = encoder.encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function decodeBase64Bytes(value: string): Uint8Array {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new Error("A game file has invalid base64 encoding.");
  const binary = atob(value);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
function decodeBase64Utf8(value: string): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(decodeBase64Bytes(value));
}

Deno.serve(async (request) => {
  const env = (name: string) => Deno.env.get(name) ?? "";
  const allowedOrigin = env("APP_ORIGIN") || "https://serendipitous-adv.github.io";
  const origin = request.headers.get("origin") ?? "";
  const headers = corsHeaders(origin, allowedOrigin);

  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") return jsonResponse(405, { error: "Method not allowed." }, headers);
  if (!allowedOrigin || origin !== allowedOrigin) return jsonResponse(403, { error: "This app origin is not allowed." }, headers);

  try {
    const supabaseUrl = env("SUPABASE_URL");
    const anonKey = env("SUPABASE_ANON_KEY");
    const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
    const appId = env("GITHUB_APP_ID");
    const privateKey = env("GITHUB_APP_PRIVATE_KEY").replace(/\\n/g, "\n");
    const installationId = env("GITHUB_APP_INSTALLATION_ID");
    const githubToken = env("GITHUB_TOKEN");
    const repository = env("GITHUB_REPOSITORY");
    const baseBranch = "main";
    const hasGitHubAppCredentials = Boolean(appId && privateKey && installationId);
    if (![supabaseUrl, anonKey, serviceKey, repository].every(Boolean) ||
        (!hasGitHubAppCredentials && !githubToken)) {
      return jsonResponse(503, { error: "The mini-game contribution service is not configured yet. Configure either GitHub App credentials or a repository-scoped GITHUB_TOKEN." }, headers);
    }

    const authorization = request.headers.get("authorization") ?? "";
    const bearer = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!bearer) return jsonResponse(401, { error: "Sign in to submit a mini-game." }, headers);

    const user = await supabaseRequest(supabaseUrl, anonKey, bearer, "/auth/v1/user");
    const userId = user?.id;
    if (!userId || user.is_anonymous || !user.email_confirmed_at) {
      return jsonResponse(403, { error: "A verified email-linked player account is required." }, headers);
    }
    const active = await supabaseRequest(supabaseUrl, anonKey, bearer, "/rest/v1/rpc/ua_is_active_player", { method: "POST", body: "{}" });
    const verified = await supabaseRequest(supabaseUrl, anonKey, bearer, "/rest/v1/rpc/ua_is_verified_player", { method: "POST", body: "{}" });
    if (active !== true || verified !== true) return jsonResponse(403, { error: "An active, verified player account is required." }, headers);

    const rawBody = await request.text();
    if (encoder.encode(rawBody).byteLength > 2_200_000) throw new Error("The complete submission request must be 2.2 MB or smaller.");
    const payload = JSON.parse(rawBody);
    const questId = payload?.quest_id;
    const manifest = payload?.manifest;
    const files = payload?.files;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(questId ?? "")) throw new Error("quest_id must be a UUID.");
    if (!manifest || manifest.schema_version !== 1 || manifest.sdk_version !== 1 || manifest.quest_id !== questId || Object.hasOwn(manifest, "id")) throw new Error("The game details are invalid or use an unsupported version.");
    if (typeof manifest.title !== "string" || manifest.title.trim().length < 2 || manifest.title.length > 80) throw new Error("Game title must contain 2–80 characters.");
    if (typeof manifest.description !== "string" || manifest.description.trim().length < 10 || manifest.description.length > 500) throw new Error("Game description must contain 10–500 characters.");
    if (manifest.entrypoint !== "game.js" || !Array.isArray(manifest.instructions) || manifest.instructions.length < 1 || manifest.instructions.length > 12 || manifest.instructions.some((line: unknown) => typeof line !== "string" || line.trim().length < 2 || line.length > 240)) throw new Error("The game instructions or entrypoint are invalid.");
    if (!Array.isArray(files) || files.length < 1 || files.length > 22) throw new Error("Provide between 1 and 22 game files.");

    const questRows = await supabaseRequest(supabaseUrl, anonKey, bearer,
      `/rest/v1/ua_quest_pages?id=eq.${questId}&status=eq.published&select=id,title,creator_id&limit=1`);
    if (!Array.isArray(questRows) || !questRows.length) throw new Error("Choose a published quest that you can contribute to.");

    const packageFiles = new Map<string, string>();
    let totalBytes = 0;
    for (const file of files) {
      if (!file || typeof file.path !== "string" || typeof file.content_base64 !== "string") throw new Error("Each file needs a path and base64 content.");
      const pathAllowed = file.path === "game.js" || file.path === "README.md" || /^assets\/[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/.test(file.path);
      if (!pathAllowed || packageFiles.has(file.path)) throw new Error(`Unsupported or duplicate package path: ${file.path}`);
      const bytes = decodeBase64Bytes(file.content_base64);
      const size = bytes.byteLength;
      if (file.path === "game.js" || file.path === "README.md") {
        new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      }
      if (size > 500_000) throw new Error(`${file.path} exceeds the 500 KB file limit.`);
      totalBytes += size;
      packageFiles.set(file.path, file.content_base64);
    }
    if (!packageFiles.has("game.js")) throw new Error("game.js is required.");
    if (totalBytes > 1_500_000) throw new Error("The complete game package must be 1.5 MB or smaller.");
    const source = decodeBase64Utf8(packageFiles.get("game.js")!);
    if (forbiddenSource(source)) throw new Error("The game uses a browser capability that is not permitted in the v1 sandbox.");
    const allowedManifestKeys = ["schema_version", "sdk_version", "quest_id", "title", "description", "entrypoint", "instructions"];
    if (Object.keys(manifest).some(key => !allowedManifestKeys.includes(key))) throw new Error("The manifest contains an unsupported property.");
    const adminHeaders = { "Content-Type": "application/json", "Prefer": "return=minimal" };
    const createdRows = await serviceRequest(supabaseUrl, serviceKey, "/rest/v1/ua_minigame_submissions?select=id,game_id", {
      method: "POST",
      headers: { ...adminHeaders, "Prefer": "return=representation" },
      body: JSON.stringify({
        quest_id: questId, submitted_by: userId,
        game_title: manifest.title.trim(), game_description: manifest.description.trim(),
        status: "submitting", github_repository: repository,
      }),
    });
    const created = Array.isArray(createdRows) ? createdRows[0] : null;
    const submissionId = created?.id;
    const gameId = created?.game_id;
    if (!submissionId || !gameId) throw new Error("The backend could not allocate a permanent game identity.");
    const gameSlug = `${manifest.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "community-game"}-${gameId.replace(/-/g, "").slice(0, 8)}`;
    const canonicalManifest = { ...manifest, id: gameSlug };
    packageFiles.set("manifest.json", base64Utf8(JSON.stringify(canonicalManifest, null, 2) + "\n"));
    await serviceRequest(supabaseUrl, serviceKey, `/rest/v1/ua_minigame_submissions?id=eq.${submissionId}`, {
      method: "PATCH", headers: adminHeaders,
      body: JSON.stringify({ game_slug: gameSlug, manifest: canonicalManifest }),
    });

    try {
      // Prefer the GitHub App installation token when configured; a narrowly scoped
      // fine-grained PAT is supported as a simpler setup fallback.
      const token = hasGitHubAppCredentials
        ? await createInstallationToken(appId, privateKey, installationId)
        : githubToken;
      const [owner, repo] = repository.split("/");
      if (!owner || !repo || repository.split("/").length !== 2) throw new Error("GITHUB_REPOSITORY must use owner/name format.");
      // Never let a new contribution silently replace an existing game package.
      try {
        await githubRequest(token, `/repos/${owner}/${repo}/contents/web/minigames/games/${gameSlug}?ref=${baseBranch}`);
        throw new Error("That game ID is already in use. Choose a different game ID.");
      } catch (error) {
        if (!(error instanceof Error) || !error.message.startsWith("GitHub API 404:")) throw error;
      }
      const baseRef = await githubRequest(token, `/repos/${owner}/${repo}/git/ref/heads/${baseBranch}`);
      const parentSha = baseRef.object.sha;
      const parentCommit = await githubRequest(token, `/repos/${owner}/${repo}/git/commits/${parentSha}`);
      const blobs = await Promise.all([...packageFiles.entries()].map(async ([path, content]) => {
        const blob = await githubRequest(token, `/repos/${owner}/${repo}/git/blobs`, {
          method: "POST", body: JSON.stringify({ content, encoding: "base64" }),
        });
        return { path: `web/minigames/games/${gameSlug}/${path}`, mode: "100644", type: "blob", sha: blob.sha };
      }));
      const tree = await githubRequest(token, `/repos/${owner}/${repo}/git/trees`, {
        method: "POST", body: JSON.stringify({ base_tree: parentCommit.tree.sha, tree: blobs }),
      });
      const commit = await githubRequest(token, `/repos/${owner}/${repo}/git/commits`, {
        method: "POST",
        body: JSON.stringify({
          message: `Add community mini-game: ${manifest.title}`,
          tree: tree.sha, parents: [parentSha],
        }),
      });
      const branch = `minigames/${gameSlug}-${submissionId}`;
      await githubRequest(token, `/repos/${owner}/${repo}/git/refs`, {
        method: "POST", body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit.sha }),
      });
      const pr = await githubRequest(token, `/repos/${owner}/${repo}/pulls`, {
        method: "POST",
        body: JSON.stringify({
          title: `[Mini-game] ${manifest.title}`,
          head: branch, base: baseBranch, draft: true, maintainer_can_modify: true,
          body: [
            "## Community mini-game contribution",
            "",
            `- **Quest:** ${questRows[0].title} (${questId})`,
            `- **Game:** ${manifest.title} (${gameId})`,
            `- **Original UA player UUID:** ${userId}`,
            `- **Submission ID:** ${submissionId}`,
            `- **SDK version:** ${manifest.sdk_version}`,
            "",
            "This is a draft PR created by the Urban Alchemy contribution service.",
            "Automated package validation and quest-creator approval are separate required gates. Do not merge or publish solely because this PR exists.",
          ].join("\n"),
        }),
      });
      await serviceRequest(supabaseUrl, serviceKey,
        `/rest/v1/ua_minigame_submissions?id=eq.${submissionId}`, {
          method: "PATCH",
          headers: adminHeaders,
          body: JSON.stringify({
            status: "submitted", github_pr_number: pr.number,
            github_pr_url: pr.html_url, github_branch: branch, head_sha: commit.sha,
          }),
        });
      return jsonResponse(201, {
        submission_id: submissionId, game_id: gameId, status: "submitted",
        pull_request_number: pr.number, pull_request_url: pr.html_url,
        branch, head_sha: commit.sha,
      }, headers);
    } catch (error) {
      await serviceRequest(supabaseUrl, serviceKey,
        `/rest/v1/ua_minigame_submissions?id=eq.${submissionId}`, {
          method: "PATCH",
          headers: adminHeaders,
          body: JSON.stringify({ status: "failed", failure_reason: String(error).slice(0, 1000) }),
        });
      throw error;
    }
  } catch (error) {
    return jsonResponse(400, { error: error instanceof Error ? error.message : "Mini-game submission failed." }, headers);
  }
});
