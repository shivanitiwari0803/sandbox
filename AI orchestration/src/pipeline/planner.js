import "dotenv/config";
import { ChatGroq } from "@langchain/groq";

// Change the model here to experiment (each model has its own rate-limit bucket)
const PLANNER_MODEL = "llama-3.3-70b-versatile";

const plannerModel = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: PLANNER_MODEL,
  temperature: 0,
  maxTokens: 800,
  maxRetries: 0,
});

export const PLANNER_PROMPT = `You are a planner for a React (Vite) project. You do not write code.
Given the user request and existing files, decide which files must be created or replaced.

Reply with ONLY valid JSON in exactly this shape:
{"files":[{"path":"src/App.jsx","purpose":"one short sentence","exports":"default App"}]}

Rules:
- Maximum 4 files. Paths must start with src/.
- Always include src/App.jsx (it imports and shows the other files) and src/App.css.
- Put each big feature (for example a game) in its own component file in src/components/ with a default export.
- Do not use images. Use emoji or CSS only.
- No explanations, no markdown, only the JSON.`;

export async function makePlan(request, files) {
  const res = await plannerModel.invoke([
    ["system", PLANNER_PROMPT],
    ["user", `Request: ${request}\n\nExisting files:\n${files.join("\n")}`],
  ]);

  const text =
    typeof res.content === "string" ? res.content : JSON.stringify(res.content);
  const jsonText = text.match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) throw new Error("Planner did not return JSON: " + text.slice(0, 200));

  const plan = JSON.parse(jsonText);
  console.log("[Plan]", PLANNER_MODEL, JSON.stringify(res.usage_metadata), JSON.stringify(plan));
  return plan;
}