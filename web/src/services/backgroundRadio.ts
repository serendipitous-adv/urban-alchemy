import { requireSupabase } from "../lib/supabase";

export type RadioProgramItem = {
  id: string;
  kind: "music" | "dj";
  title: string;
  program_category: "chillhop" | "dj_interlude";
  creator_name: string | null;
  audio_url: string | null;
  script_text: string | null;
  sort_order: number;
  license_code: string;
  license_url: string | null;
  source_url: string | null;
};

export type RadioState = {
  playing: boolean;
  paused: boolean;
  title: string;
  kind: "music" | "dj" | null;
  error: string;
};

let audio: HTMLAudioElement | null = null;
let audioContext: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let audioSource: MediaElementAudioSourceNode | null = null;
export function getBackgroundRadioAnalyser(): AnalyserNode | null {
  if (!audio || typeof window === "undefined" || !("AudioContext" in window)) return null;
  try { if (!audioContext) audioContext = new AudioContext(); if (!analyser) { analyser = audioContext.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.84; audioSource = audioContext.createMediaElementSource(audio); audioSource.connect(analyser); analyser.connect(audioContext.destination); } if (audioContext.state === "suspended") void audioContext.resume(); return analyser; } catch (error) { console.warn("Urban Alchemy radio visualization:", error); return null; }
}
export function setBackgroundRadioVolume(value: number): void { if (audio) audio.volume = Math.max(0, Math.min(1, value)); }
let program: RadioProgramItem[] = [];
let currentIndex = -1;
let playing = false;
let paused = false;
let currentTitle = "";
let currentKind: RadioState["kind"] = null;
let lastError = "";
let loading: Promise<RadioProgramItem[]> | null = null;
let failedItems = 0;
let playbackGeneration = 0;
let currentUtterance: SpeechSynthesisUtterance | null = null;
let lastMusicItemId: string | null = null;

export function getRadioState(): RadioState {
  return { playing, paused, title: currentTitle, kind: currentKind, error: lastError };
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
      .select("id,kind,title,program_category,creator_name,audio_url,script_text,sort_order,license_code,license_url,source_url")
      .eq("is_active", true)
      .not("rights_verified_at", "is", null)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    const resolvedItems = await Promise.all((data ?? []).map(async (item: RadioProgramItem) => {
      if (item.kind === "music" && !item.audio_url && item.source_url) {
        const { data: source, error: sourceError } = await client.functions.invoke(
          "background-radio-track-source",
          { body: { source_url: item.source_url } }
        );
        if (sourceError || typeof source?.audio_url !== "string" || !source.audio_url.startsWith("https://")) {
          return null;
        }
        return { ...item, audio_url: source.audio_url };
      }
      return item;
    }));

    return resolvedItems.filter((item): item is RadioProgramItem => !!item && (
      item.kind === "dj"
        ? typeof item.script_text === "string" && item.script_text.trim().length > 0
        : typeof item.audio_url === "string" && item.audio_url.startsWith("https://")
    ));
  })();
  try {
    return await loading;
  } finally {
    loading = null;
  }
}

function prepareNextRotation(items: RadioProgramItem[]): RadioProgramItem[] {
  const shuffledMusic = items.filter(item => item.kind === "music");
  const shuffledDj = items.filter(item => item.kind === "dj");

  for (let index = shuffledMusic.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffledMusic[index], shuffledMusic[swapIndex]] = [shuffledMusic[swapIndex], shuffledMusic[index]];
  }
  for (let index = shuffledDj.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffledDj[index], shuffledDj[swapIndex]] = [shuffledDj[swapIndex], shuffledDj[index]];
  }

  // Avoid repeating the last song at the boundary between complete rotations.
  if (shuffledMusic.length > 1 && shuffledMusic[0].id === lastMusicItemId) {
    [shuffledMusic[0], shuffledMusic[1]] = [shuffledMusic[1], shuffledMusic[0]];
  }

  // Spread short DJ interludes evenly through a large music library.
  const nextRotation: RadioProgramItem[] = [];
  let djIndex = 0;
  shuffledMusic.forEach((track, index) => {
    nextRotation.push(track);
    const nextDjThreshold = Math.round((djIndex + 1) * shuffledMusic.length / (shuffledDj.length + 1));
    if (djIndex < shuffledDj.length && index + 1 >= nextDjThreshold) {
      nextRotation.push(shuffledDj[djIndex++]);
    }
  });
  while (djIndex < shuffledDj.length) nextRotation.push(shuffledDj[djIndex++]);
  return nextRotation;
}

function cancelSpeech(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  currentUtterance = null;
}

function stopWithError(message: string): void {
  playbackGeneration++;
  audio?.pause();
  cancelSpeech();
  playing = false;
  paused = false;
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
  if (!program.length) return;
  if (currentIndex >= program.length - 1) {
    program = prepareNextRotation(program);
    currentIndex = -1;
  }
  currentIndex++;
  const item = program[currentIndex];
  if (item.kind === "music") lastMusicItemId = item.id;
  const generation = ++playbackGeneration;
  currentTitle = item.title;
  currentKind = item.kind;
  playing = true;
  paused = false;
  lastError = "";
  publishState();

  if (item.kind === "dj") {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      skipFailedItem(generation);
      return;
    }
    audio?.pause();
    const utterance = new SpeechSynthesisUtterance(item.script_text ?? "");
    utterance.rate = 0.9;
    utterance.pitch = 0.94;
    utterance.volume = 0.25;
    utterance.lang = navigator.language || "en-US";
    currentUtterance = utterance;
    utterance.onstart = () => {
      if (generation !== playbackGeneration) return;
      failedItems = 0;
      publishState();
    };
    utterance.onend = () => {
      if (generation !== playbackGeneration) return;
      currentUtterance = null;
      playCurrent();
    };
    utterance.onerror = () => {
      if (generation === playbackGeneration) skipFailedItem(generation);
    };
    window.speechSynthesis.speak(utterance);
    return;
  }

  if (!audio || !item.audio_url) {
    skipFailedItem(generation);
    return;
  }
  cancelSpeech();
  audio.src = item.audio_url;
  audio.load();
  audio.onerror = () => skipFailedItem(generation);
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
    program = prepareNextRotation(await loadProgram());
    if (!program.length) {
      lastError = "The station playlist is empty.";
      publishState();
    }
  } catch {
    lastError = "The station catalog is temporarily unavailable.";
    publishState();
  }
}

export async function toggleBackgroundRadio(): Promise<RadioState> {
  if (playing) {
    playbackGeneration++;
    audio?.pause();
    cancelSpeech();
    playing = false;
    paused = false;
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
      audio.crossOrigin = "anonymous";
      audio.preload = "auto";
      audio.volume = 0.28;
      audio.addEventListener("ended", playCurrent);
    }
    failedItems = 0;
    // Create/resume the Web Audio graph inside the initiating player gesture.
    void getBackgroundRadioAnalyser();
    playCurrent();
  } catch {
    stopWithError("The station could not connect. Try again in a moment.");
  }
  return getRadioState();
}


/** Pause the current song or spoken interlude without losing its position. */
export function pauseBackgroundRadio(): RadioState {
  if (!playing || paused) return getRadioState();
  paused = true;
  audio?.pause();
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.pause();
  }
  publishState();
  return getRadioState();
}

/** Resume the current song or spoken interlude from its paused position. */
export function resumeBackgroundRadio(): RadioState {
  if (!playing || !paused) return getRadioState();
  paused = false;
  if (currentKind === "dj") {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.resume();
      publishState();
    }
    return getRadioState();
  }
  if (audio) {
    void audio.play().then(() => {
      publishState();
    }).catch(() => {
      paused = true;
      lastError = "Tap play to resume Background Radio.";
      publishState();
    });
  }
  publishState();
  return getRadioState();
}

/** Move one item in the station rotation, preserving the shared player. */
export function skipBackgroundRadio(direction: "previous" | "next"): RadioState {
  if (!program.length || !playing) return getRadioState();
  failedItems = 0;
  if (direction === "previous") {
    const targetIndex = currentIndex <= 0 ? program.length - 1 : currentIndex - 1;
    currentIndex = targetIndex - 1;
  }
  playCurrent();
  return getRadioState();
}
