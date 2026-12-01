import axios from "axios";
import { AGENTS } from "./agents.js";
import { PLANNER_PROMPT } from "./planner.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const HANDOFF_ERRORS = [
  "429", "rate limit", "model_not_found", "does not exist",
  "tool_use_failed", "empty output", "bad plan", "503", "over capacity",
];
const isHandoffError = (e) =>
  HANDOFF_ERRORS.some((s) => (e?.message || "").toLowerCase().includes(s));

function retryDelayMs(e) {
  const m = (e?.message || "").match(/try again in ([\d.]+)(ms|s)/);
  const sec = m ? (m[2] === "ms" ? parseFloat(m[1]) / 1000 : parseFloat(m[1])) : 10;
  return Math.min(Math.max(sec + 2, 5), 45) * 1000;
}

const text = (res) =>
  typeof res.content === "string" ? res.content : JSON.stringify(res.content);

const stripFences = (s) =>
  s.replace(/^\s*```[a-zA-Z]*\n?/, "").replace(/\n?```\s*$/, "").trim();

// Zero-token summary of a written file: import/export lines + the CSS classes it uses
const summarize = (code) => {
  const sigs = code
    .split("\n")
    .filter((l) => /^\s*(import|export)\b/.test(l))
    .join(" | ");
  const classes = [
    ...new Set(
      [...code.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\})/g)].flatMap((m) =>
        (m[1] || m[2]).split(/\s+/)
      )
    ),
  ].filter((c) => c && !c.includes("$"));
  return `${sigs} | classes: ${classes.join(" ")}`.slice(0, 600);
};

function handoffNote(state) {
  const plan = state.plan || [];
  const done = state.done.map((d) => `- ${d.path}: ${d.summary}`).join("\n") || "- nothing yet";
  const todo = plan.slice(state.next).map((f) => `- ${f.path}: ${f.purpose}`).join("\n");
  return `Request: ${state.request}\n\nDONE so far:\n${done}\n\nREMAINING:\n${todo}`;
}

// Runs fn with the current agent. If it is exhausted or fails, hand over to the next agent.
async function withHandoff(state, label, fn) {
  let waits = 0;
  while (true) {
    const agent = AGENTS[state.agentIndex];
    try {
      return await fn(agent);
    } catch (e) {
      if (!isHandoffError(e)) throw e;
      console.warn(`[Pipeline] ${agent.name} (${agent.modelId}) stopped at "${label}": ${(e.message || "").slice(0, 100)}`);
      if (state.agentIndex < AGENTS.length - 1) {
        state.agentIndex++;
        const next = AGENTS[state.agentIndex];
        console.log(`[Pipeline] handoff -> ${next.name} (${next.modelId})`);
        state.emit("handoff", { to: next.name, model: next.modelId });
        continue;
      }
      if (waits >= 2) throw e;
      waits++;
      const ms = retryDelayMs(e);
      console.log(`[Pipeline] all agents busy, waiting ${ms}ms`);
      state.emit("waiting", { ms });
      await sleep(ms);
      state.agentIndex = 0;
    }
  }
}

async function makePlan(state, existingFiles) {
  const plan = await withHandoff(state, "plan", async (agent) => {
    const res = await agent.llm.invoke([
      ["system", PLANNER_PROMPT],
      ["user", `Request: ${state.request}\n\nExisting files:\n${existingFiles.join("\n")}`],
    ]);
    console.log("[Pipeline] plan tokens:", agent.modelId, JSON.stringify(res.usage_metadata));
    const json = text(res).match(/\{[\s\S]*\}/)?.[0];
    if (!json) throw new Error("bad plan: no JSON");
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed.files) || !parsed.files.length) throw new Error("bad plan: no files");
    return parsed.files;
  });

  // components first, App.jsx and App.css last
  const rank = (p) => (p === "src/App.jsx" ? 2 : p === "src/App.css" ? 3 : 1);
  return plan.sort((a, b) => rank(a.path) - rank(b.path));
}

async function writeFile(projectId, path, content) {
  await axios.patch(
    `http://sandbox-service-${projectId}:3000/update-files`,
    { updates: [{ file: path, content }] },
    { timeout: 30000 }
  );
}

export async function runPipeline(request, projectId, emit = () => {}) {
  const base = `http://sandbox-service-${projectId}:3000`;
  const list = await axios.get(`${base}/list-files`, { timeout: 10000 });

  const state = { request, plan: null, done: [], next: 0, agentIndex: 0, emit };
  state.plan = await makePlan(state, list.data.files);
  console.log("[Pipeline] plan:", state.plan.map((f) => f.path).join(", "));
  emit("plan", { files: state.plan.map((f) => f.path) });

  while (state.next < state.plan.length) {
    const step = state.plan[state.next];
    emit("step", { path: step.path, index: state.next + 1, total: state.plan.length });

    const code = await withHandoff(state, step.path, async (agent) => {
      const res = await agent.llm.invoke([
        [
          "system",
          "You write ONE file for a React (Vite) project. Reply with ONLY the complete file content. No markdown fences, no explanations. Do not use image files; use emoji or CSS.",
        ],
        [
          "user",
          `${handoffNote(state)}\n\nWrite this file now: ${step.path}\nPurpose: ${step.purpose}\n` +
            (step.path === "src/App.jsx"
              ? "It must import and render the components listed under DONE, using their exact export names.\n"
              : "") +
            (step.path.endsWith(".css")
              ? "Write CSS for EVERY class listed under DONE after 'classes:'. Use CSS grid for game boards (for example grid-template-columns: repeat(3, 80px) for a 3x3 board), a centered container with max-width 900px, readable font sizes, CSS color variables, rounded corners and hover effects. Do not keep Vite template styles.\n"
              : ""),
        ],
      ]);
      console.log("[Pipeline] code tokens:", step.path, agent.modelId, JSON.stringify(res.usage_metadata), res.response_metadata?.finish_reason);
      const out = stripFences(text(res));
      if (out.length < 20) throw new Error("empty output");
      return out;
    });

    await writeFile(projectId, step.path, code);
    state.done.push({ path: step.path, summary: summarize(code) });
    state.next++; // the next agent (or the same one) continues from the NEXT step
    console.log(`[Pipeline] wrote ${step.path} (${state.next}/${state.plan.length})`);
    emit("file", { path: step.path, done: state.next, total: state.plan.length });
  }

  return {
    written: state.done.map((d) => d.path),
    lastAgent: AGENTS[state.agentIndex].name,
  };
}