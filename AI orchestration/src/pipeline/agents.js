import "dotenv/config";
import { ChatGroq } from "@langchain/groq";

const make = (model) =>
  new ChatGroq({
    apiKey: process.env.GROQ_API_KEY,
    model,
    temperature: 0,
    maxTokens: 6000,
    maxRetries: 0,
    modelKwargs: { reasoning_effort: "low" },
  });

// Order = handoff order. Agent 1 starts; when it is exhausted, Agent 2 continues, and so on.
// Only these two models are verified to exist on your key. Add more after checking /models.
export const AGENTS = [
  { name: "agent-1", modelId: "openai/gpt-oss-20b", llm: make("openai/gpt-oss-20b") },
  { name: "agent-2", modelId: "openai/gpt-oss-120b", llm: make("openai/gpt-oss-120b") },
];