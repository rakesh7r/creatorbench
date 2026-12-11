export const VOICE_GROUPS = [
  {
    label: "American · Female",
    voices: [
      { id: "af_heart", name: "Heart", tone: "Warm, expressive narration" },
      { id: "af_bella", name: "Bella", tone: "Soft, intimate delivery" },
      { id: "af_nova", name: "Nova", tone: "Bright, conversational" },
    ],
  },
  {
    label: "American · Male",
    voices: [
      { id: "am_adam", name: "Adam", tone: "Deep, steady narration" },
      { id: "am_michael", name: "Michael", tone: "Clear, grounded delivery" },
      { id: "am_puck", name: "Puck", tone: "Lively, playful delivery" },
    ],
  },
  {
    label: "British · Female",
    voices: [
      { id: "bf_emma", name: "Emma", tone: "Composed, articulate narration" },
      { id: "bf_isabella", name: "Isabella", tone: "Measured, gentle delivery" },
    ],
  },
  {
    label: "British · Male",
    voices: [
      { id: "bm_george", name: "George", tone: "Rich, deliberate narration" },
      { id: "bm_fable", name: "Fable", tone: "Animated storytelling" },
    ],
  },
] as const;

export type VoiceId = (typeof VOICE_GROUPS)[number]["voices"][number]["id"];
