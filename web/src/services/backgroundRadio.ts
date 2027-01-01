import { requireSupabase } from "../lib/supabase";

export type RadioProgramItem = {
  id: string;
  kind: "music" | "dj";
  title: string;
  program_category: "chillhop" | "dj_interlude";
  creator_name: string | null;
  audio_url: string;
  sort_order: number;
  license_code: string;
  license_url: string | null;
  source_url: string | null;
};

export type RadioState = {
  playing: boolean;
  title: string;
  kind: "music" | "dj" | null;
  error: string;
};

let audio: HTMLAudioElement | null = null;
let program: RadioProgramItem[] = [];
let currentIndex = -1;
let playing = false;
let currentTitle = "";
let currentKind: RadioState["kind"] = null;
let lastError = "";
let loading: Promise<RadioProgramItem[]> | null = null;
let failedItems = 0;
let playbackGeneration = 0;

export function getRadioState(): RadioState {
  return { playing, title: currentTitle, kind: currentKind, error: lastError };
}

function publishState(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<RadioState>("ua:radio-state", { detail: getRadioState() }));
  }
}

async function loadProgram(): Promise<RadioProgramItem[]> {
  if (loading) return loading;
  loading = (async () => {
    const client = requireSupabase() as any;
    const { data, error } = await client
      .from("ua_radio_program_items")
      .select("id,kind,title,program_category,creator_name,audio_url,sort_order,license_code,license_url,source_url")
      .eq("is_active", true)
      .not("rights_verified_at", "is", null)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    return (data ?? []).filter((item: RadioProgramItem) =>
      typeof item.audio_url === "string" && item.audio_url.startsWith("https://")
    ) as RadioProgramItem[];
  })();
  try {
    return await loading;
  } finally {
    loading = null;
  }
}

function stopWithError(message: string): void {
  playbackGeneration++;
  audio?.pause();
  playing = false;
  currentTitle = "";
  currentKind = null;
  lastError = message;
  publishState();
}

function skipFailedItem(generation: number): void {
  if (generation !== playbackGeneration) return;
  failedItems++;
  if (failedItems >= program.length) {
    stopWithError("The station audio is temporarily unavailable.");
    return;
  }
  playCurrent();
}

function playCurrent(): void {
  if (!audio || !program.length) return;
  currentIndex = (currentIndex + 1) % program.length;
  const item = program[currentIndex];
  const generation = ++playbackGeneration;
  currentTitle = item.title;
  currentKind = item.kind;
  playing = true;
  lastError = "";
  audio.src = item.audio_url;
  audio.load();
  audio.onerror = () => skipFailedItem(generation);
  publishState();
  void audio.play().then(() => {
    if (generation !== playbackGeneration) return;
    failedItems = 0;
    lastError = "";
    publishState();
  }).catch(error => {
    if (generation !== playbackGeneration) return;
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      stopWithError("Tap the speaker again to allow audio playback.");
      return;
    }
    skipFailedItem(generation);
  });
}

export async function preloadBackgroundRadio(): Promise<void> {
  try {
    program = await loadProgram();
  } catch {
    lastError = "The station catalog is temporarily unavailable.";
    publishState();
  }
}

export async function toggleBackgroundRadio(): Promise<RadioState> {
  if (playing) {
    playbackGeneration++;
    audio?.pause();
    playing = false;
    publishState();
    return getRadioState();
  }

  lastError = "";
  // Never await the playlist inside the tap handler: mobile browsers can revoke
  // transient user activation across an await, causing HTMLAudioElement.play() to fail.
  if (!program.length) {
    if (!loading) void preloadBackgroundRadio();
    stopWithError(loading ? "The station is preparing. Tap the speaker again in a moment." : "The station is being prepared. Check back soon.");
    return getRadioState();
  }
  try {
    if (!audio) {
      audio = new Audio();
      audio.preload = "auto";
      audio.volume = 0.28;
      audio.addEventListener("ended", playCurrent);
    }
    failedItems = 0;
    playCurrent();
  } catch {
    stopWithError("The station could not connect. Try again in a moment.");
  }
  return getRadioState();
}
