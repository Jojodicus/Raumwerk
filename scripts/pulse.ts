import { existsSync, readFileSync } from "node:fs";
import { live } from "./live.ts";
import { ownFolder } from "./private.ts";
// Claude Code runs this after every step, so the app can show that the
// assistant is alive, needs an answer or has finished. Only the conversation
// that uses the home tools counts.
type Step = {
  session_id: string;
  hook_event_name: string;
  tool_name?: string;
  tool_input?: { command?: string };
};
const {
  session_id: session,
  hook_event_name: event,
  tool_name: tool = "",
  tool_input: input,
} = JSON.parse(readFileSync(0, "utf8")) as Step;
const folder = ownFolder();
if (existsSync(folder)) {
  const home = live(folder),
    job = home.saved(),
    ours =
      tool.startsWith("mcp__raumwerk__") ||
      (tool === "Bash" && /pnpm( -s)? notes\b/.test(input?.command ?? ""));
  if (job?.state === "done") {
    if (ours) home.report({ session, state: "done" });
  } else if (job && (ours || job.session === session)) {
    if (event === "PostToolUse") {
      home.report({
        session,
        state: "working",
        // The question was answered.
        ...(job.state === "asks" && { text: "Working on it" }),
      });
    } else if (event === "Notification")
      home.report({ state: "asks", text: "Needs your answer in its window" });
    else home.report({ state: "done", text: "Finished" });
  }
}
