// What the assistant is doing, as the app shows it. Times are ages in
// milliseconds, since the clocks of two devices differ.
export type Job = {
  state: "working" | "asks" | "done";
  text: string;
  // The note it is about.
  note?: string;
  since: number;
  quiet: number;
};
// Whether a call reaches the assistant at once, after its current work, or not.
export type Heard = "now" | "later" | "never";
export type Assistant = { listening: boolean; job?: Job };
