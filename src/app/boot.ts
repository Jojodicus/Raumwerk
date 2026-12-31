import "./style.css";
import "./boot.css";
// Starts the app. While the model cannot load, the local server shows a calm
// page and reloads it with the next change.
const problem = document.createElement("main");
problem.id = "problem";
problem.setAttribute("role", "status");
function show(message: string) {
  const title = document.createElement("h1"),
    text = document.createElement("p"),
    details = document.createElement("pre");
  title.textContent = "Your assistant is still working on the model";
  text.textContent =
    "This page comes back by itself. If it stays, copy this to your assistant:";
  details.textContent = message;
  problem.replaceChildren(title, text, details);
  document.body.replaceChildren(problem);
}
// Syntax errors and missing files, with their place in the source.
import.meta.hot?.on("vite:error", ({ err }) =>
  show([err.message, err.id].filter(Boolean).join("\n")),
);
import("./main.ts").catch((error: Error) => {
  if (!import.meta.env.DEV) throw error;
  // The server reports files it could not deliver itself.
  if (!problem.isConnected) show(error.stack ?? String(error));
  console.error(error);
});
