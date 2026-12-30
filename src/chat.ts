// Doors I and II: a streamed, multi-turn chat. Every turn goes to data/log.jsonl.
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import type OpenAI from "openai";
import { MODEL, createClient, loadConfig, systemMessage } from "./lib/client.js";
import { LOG_PATH, logTurn } from "./lib/log.js";

const config = loadConfig();
const client = createClient(config);

const coach = " You are a patient coding coach for a beginner who codes on an Android phone. Keep answers short and simple, and end with one small practice task.";

const messages: OpenAI.ChatCompletionMessageParam[] = [{ role: "system", content: systemMessage(config) + coach }];
let count = 0;

console.log(`You are talking to ${config.name}, your coding coach, on ${MODEL}.`);
console.log(`Saved to ${LOG_PATH}. Type /stats or /exit.\n`);

const rl = createInterface({ input: stdin, output: stdout });
rl.on("SIGINT", () => {
  rl.close();
  process.exit(0);
});

while (true) {
  let text: string;
  try {
    text = (await rl.question("You: ")).trim();
  } catch {
    break; // input closed
  }
  if (!text) continue;
  if (text === "/exit" || text === "/quit") break;
  if (text === "/stats") {
    console.log(`Messages answered this session: ${count}\n`);
    continue;
  }

  messages.push({ role: "user", content: text });
  logTurn("user", text);

  stdout.write(`${config.name}: `);
  let reply = "";
  try {
    const stream = await client.chat.completions.create({ model: MODEL, messages, stream: true });
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content ?? "";
      reply += delta;
      stdout.write(delta);
    }
  } catch (err) {
    console.error(`\n[error] ${(err as Error).message}`);
    messages.pop();
    continue;
  }
  stdout.write("\n\n");

  messages.push({ role: "assistant", content: reply });
  logTurn("assistant", reply);
  count++;
}

rl.close();
