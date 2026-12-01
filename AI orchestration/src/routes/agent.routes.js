import { Router } from "express";
import agent from "../agents/code.agent.js";
import axios from "axios";
import { makePlan } from "../pipeline/planner.js";
import { runPipeline } from "../pipeline/runner.js";

const agentRouter = Router();

let isAgentBusy = false;

const MAX_ATTEMPTS = 3;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function buildPrompt(message, projectId) {
  const base = `http://sandbox-service-${projectId}:3000`;

  const list = await axios.get(`${base}/list-files`, { timeout: 10000 });
  const files = list.data.files;

  const read = await axios.get(`${base}/read-files`, {
    params: { files: "src/App.jsx" },
    timeout: 20000,
  });
  const appJsx = Object.values(read.data.files?.[0] || {})[0] || "";

  console.log(
    `[AI] Preloaded ${files.length} file paths and src/App.jsx (${appJsx.length} chars)`
  );

  return `User request: ${message}

Project files:
${files.join("\n")}

Current src/App.jsx:
${appJsx}`;
}

// Returns how long to wait before retrying, or null if the error should not be retried
function getRetryDelayMs(error) {
  const msg = error?.message || "";

  // Model wrote invalid JSON for a tool call. Nothing was executed yet, so retry quickly.
  if (msg.includes("tool_use_failed")) return 1000;

  // Groq rate limit: Groq says how long to wait, e.g. "Please try again in 13.17s"
  if (error?.status === 429 || msg.includes("429")) {
    let seconds = 10;
    const match = msg.match(/try again in ([\d.]+)(ms|s)/);
    if (match) {
      seconds = match[2] === "ms" ? parseFloat(match[1]) / 1000 : parseFloat(match[1]);
    }
    return Math.min(Math.max(seconds + 2, 5), 45) * 1000;
  }

  return null;
}

async function invokeWithRetry(input, config) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await agent.invoke(input, config);
    } catch (error) {
      const delay = getRetryDelayMs(error);
      if (delay === null || attempt >= MAX_ATTEMPTS) throw error;

      console.warn(
        `[AI] Attempt ${attempt} failed: ${(error.message || "").slice(0, 120)}`
      );
      console.warn(`[AI] Retrying in ${delay}ms`);
      await sleep(delay);
    }
  }
}

agentRouter.post("/invoke", async (req, res) => {
  const startedAt = Date.now();
  const { message, projectId } = req.body;

  if (!message || !projectId) {
    return res.status(400).json({
      error: "Message and projectId are required",
    });
  }

  // Prevent concurrent agent requests
  if (isAgentBusy) {
    return res.status(429).json({
      error: "Agent is currently busy",
      message: "Please wait for the current request to complete.",
    });
  }

  isAgentBusy = true;

  console.log("[AI] Invoke request received");
  console.log("[AI] Project ID:", projectId);
  console.log("[AI] Message length:", message.length);

  try {
    console.log("[AI] Calling agent.invoke()");

    const response = await invokeWithRetry(
      {
        messages: [
          {
            role: "user",
            content: await buildPrompt(message, projectId),
          },
        ],
      },
      {
        context: {
          projectId,
        },
      }
    );

    console.log(
      `[AI] Agent completed in ${Date.now() - startedAt}ms`
    );

    return res.json({ response });

  } catch (error) {
    console.error(
      `[AI] Agent failed after ${Date.now() - startedAt}ms:`,
      error.message
    );

    const isRateLimit = error.status === 429 ||
      error.message?.includes("429");

    return res.status(isRateLimit ? 429 : 500).json({
      error: isRateLimit
        ? "Groq rate limit exceeded"
        : "Failed to invoke agent",
      details: error.message,
    });

  } finally {
    isAgentBusy = false;
    console.log("[AI] Agent lock released");
  }
});

agentRouter.post("/plan", async (req, res) => {
  const { message, projectId } = req.body;

  if (!message || !projectId) {
    return res.status(400).json({ error: "Message and projectId are required" });
  }

  try {
    const list = await axios.get(
      `http://sandbox-service-${projectId}:3000/list-files`,
      { timeout: 10000 }
    );
    const plan = await makePlan(message, list.data.files);
    return res.json({ plan });
  } catch (error) {
    console.error("[Plan] failed:", error.message);
    return res.status(500).json({ error: "Planning failed", details: error.message });
  }
});
agentRouter.post("/pipeline", async (req, res) => {
  const startedAt = Date.now();
  const { message, projectId } = req.body;

  if (!message || !projectId) {
    return res.status(400).json({ error: "Message and projectId are required" });
  }

  // SSE headers go out only after validation
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // tells NGINX not to buffer the stream
  });

  let closed = false;
  res.on("close", () => {
    closed = true;
  });

  const send = (event, data) => {
    if (closed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // keeps the connection alive through proxies while the LLM is thinking
  const heartbeat = setInterval(() => {
    if (!closed) res.write(": ping\n\n");
  }, 15000);

  try {
    send("start", { message });
    const result = await runPipeline(message, projectId, send);
    send("done", result);
    console.log(`[Pipeline] completed in ${Date.now() - startedAt}ms`);
  } catch (error) {
    console.error(`[Pipeline] failed after ${Date.now() - startedAt}ms:`, error.stack);
    send("error", { error: "Pipeline failed", details: error.message });
  } finally {
    clearInterval(heartbeat);
    res.end();
  }
});

export default agentRouter;