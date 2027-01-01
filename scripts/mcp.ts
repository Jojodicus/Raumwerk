import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tools, use, type Answer, type Tool } from "./assistant.ts";
// The assistant's tools over MCP. See .mcp.json.
const run = promisify(execFile);
async function fresh(name: string, input: unknown): Promise<Answer> {
  try {
    const { stdout } = await run(
      process.execPath,
      [import.meta.dirname + "/notes.ts", name, JSON.stringify(input)],
      { maxBuffer: 1e8 },
    );
    return { text: stdout.trim() };
  } catch (error) {
    throw Error((error as { stderr?: string }).stderr?.trim() || String(error));
  }
}
serveStdio(() => {
  const server = new McpServer(
    { name: "raumwerk", version: "1.0.0" },
    {
      instructions:
        "The user's home, open in Raumwerk. Start with notes. Tell progress before longer work, look at the result, then answer each note.",
    },
  );
  for (const [name, tool] of Object.entries<Tool>(tools))
    server.registerTool(
      name,
      { description: tool.about, inputSchema: tool.input },
      async (input: unknown) => {
        const { text, image } = await (tool.fresh ? fresh : use)(name, input);
        return {
          content: [
            { type: "text" as const, text },
            ...(image
              ? [
                  {
                    type: "image" as const,
                    data: image.toString("base64"),
                    mimeType: "image/jpeg",
                  },
                ]
              : []),
          ],
        };
      },
    );
  return server;
});
// The hidden browser goes with the conversation.
process.stdin.on("end", () => {
  void import("./look.ts")
    .then((look) => look.close())
    .then(() => process.exit());
});
