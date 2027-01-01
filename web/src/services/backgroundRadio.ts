import { requireSupabase } from "../lib/supabase";

export type RadioProgramItem = {
  id: string;
  kind: "music" | "dj";
  title: string;
  program_category: "chillhop" | "childhood" | "dj_interlude";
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
  audio?.pause();
  playing = false;
  currentTitle = "";
  currentKind = null;
  lastError = message;
  publishState();
}

function playCurrent(): void {
  if (!audio || !program.length) return;
  currentIndex = (currentIndex + 1) % program.length;
  const item = program[currentIndex];
  currentTitle = item.title;
  currentKind = item.kind;
  audio.src = item.audio_url;
  audio.load();
  void audio.play().then(() => {
    playing = true;
    lastError = "";
    failedItems = 0;
    publishState();
  }).catch(() => {
    failedItems++;
    if (failedItems >= program.length) {
      stopWithError("The station could not load its audio. Try again when your connection is stable.");
      return;
    }
    playCurrent();
  });
}

export async function toggleBackgroundRadio(): Promise<RadioState> {
  if (playing) {
    audio?.pause();
    playing = false;
    publishState();
    return getRadioState();
  }

  lastError = "";
  try {
    if (!program.length) program = await loadProgram();
    if (!program.length) {
      stopWithError("The station is being prepared. Check back soon.");
      return getRadioState();
    }
    if (!audio) {
      audio = new Audio();
      audio.preload = "auto";
      audio.volume = 0.28;
      audio.addEventListener("ended", playCurrent);
      audio.addEventListener("error", () => {
        failedItems++;
        if (failedItems >= program.length) {
          stopWithError("The station audio is temporarily unavailable.");
        } else {
          playCurrent();
        }
      });
    }
    failedItems = 0;
    playCurrent();
  } catch {
    stopWithError("The station could not connect. Try again in a moment.");
  }
  return getRadioState();
}
