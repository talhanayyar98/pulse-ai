import { createServer } from "node:http";
import mongoose from "mongoose";
import next from "next";
import { env } from "@/lib/env";
import { createEmbeddingClient } from "@/lib/server/ai/embeddings";
import { createGeminiClient } from "@/lib/server/ai/gemini";
import { createChatService } from "@/lib/server/chat/chat-service";
import { geminiResponder } from "@/lib/server/chat/gemini-responder";
import { type ChatResponder, standInResponder } from "@/lib/server/chat/responder";
import { createChatSocketServer } from "@/lib/server/chat/socket-server";
import { taskContext } from "@/lib/server/rag/task-context";
import { createTaskIndex } from "@/lib/server/rag/task-index";
import { getSettings } from "@/lib/server/settings";

/*
 * The web process: the Next.js app plus the assistant chat's WebSocket, on one port.
 * `npm run dev` runs it in development, `npm start` serves the production build.
 * The chat keeps state in memory, so run one copy of this process.
 */

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT) || 3000;

function log(message: string): void {
  console.log(`[web] ${new Date().toISOString()} ${message}`);
}

const app = next({ dev, port });
// Loads .env files too, so the environment is complete from here on.
await app.prepare();
const handle = app.getRequestHandler();

/**
 * Gemini writes the chat's replies when there's a key, told of the person's tasks and of those
 * its embeddings find for the message; a stand-in writes them otherwise.
 */
function chatResponder(): ChatResponder {
  const gemini = env.gemini;
  if (!gemini) {
    log("chat: no GEMINI_API_KEY, so a stand-in writes preview replies");
    return standInResponder();
  }
  const { apiKey, model, embeddingModel } = gemini;
  log(`chat: replies come from Gemini (${model}), task search from ${embeddingModel}`);
  const index = createTaskIndex(createEmbeddingClient({ apiKey, model: embeddingModel }));
  return geminiResponder({
    client: createGeminiClient({ apiKey, model }),
    settingsOf: getSettings,
    tasksFor: taskContext({ index }),
  });
}

const chat = createChatSocketServer({
  service: createChatService({ responder: chatResponder() }),
  authSecret: env.authSecret,
});

const server = createServer((request, response) => {
  handle(request, response).catch((error: unknown) => {
    console.error("[web] request failed", error);
  });
});

// Next adds its own upgrade listener with the first request: it serves dev hot reloading and
// leaves the chat's path alone.
server.on("upgrade", (request, socket, head) => {
  if (chat.handles(request)) void chat.handleUpgrade(request, socket, head);
});

server.listen(port, () => {
  log(`ready on http://localhost:${port}${dev ? " (development)" : ""}`);
});

async function stop(signal: string): Promise<void> {
  log(`${signal}: stopping`);
  server.close();
  await chat.close();
  await app.close();
  await mongoose.disconnect();
  process.exit(0);
}

process.once("SIGINT", () => void stop("SIGINT"));
process.once("SIGTERM", () => void stop("SIGTERM"));
