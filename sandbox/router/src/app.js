
import express from "express";
import morgan from "morgan";
import http from "http";
import { createProxyMiddleware } from "http-proxy-middleware";
import { refreshTTL } from "./config/redis.js";

const app = express();
const server = http.createServer(app);

app.use(morgan("combined"));

app.get("/api/status/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/api/status/ready", (req, res) => {
  res.status(200).json({ status: "ready" });
});

const proxies = {};
const agentProxies = {};

function getProxy(sandboxId) {
  const target = `http://sandbox-service-${sandboxId}`;

  if (!proxies[sandboxId]) {
    proxies[sandboxId] = createProxyMiddleware({
      target,
      changeOrigin: true,
      ws: false,
    });
  }

  return proxies[sandboxId];
}

function getAgentProxy(sandboxId) {
  const target = `http://sandbox-service-${sandboxId}:3000`;

  if (!agentProxies[sandboxId]) {
    agentProxies[sandboxId] = createProxyMiddleware({
      target,
      changeOrigin: true,
      ws: false,
    });
  }

  return agentProxies[sandboxId];
}

// HTTP proxy routing
app.use(async (req, res, next) => {
  const host = req.headers.host?.split(":")[0];

  if (!host) {
    return res.status(400).send("Missing host");
  }

  const [sandboxId, type] = host.split(".");

  if (!sandboxId || !["agent", "preview"].includes(type)) {
    return res.status(404).send("Invalid sandbox host");
  }

  await refreshTTL(sandboxId)

  if (type === "agent") {
    return getAgentProxy(sandboxId)(req, res, next);
  }

  return getProxy(sandboxId)(req, res, next);
});

// WebSocket proxy routing
server.on("upgrade", (req, socket, head) => {
  const host = req.headers.host?.split(":")[0];

  if (!host) {
    socket.destroy();
    return;
  }

  const [sandboxId, type] = host.split(".");

  console.log(`WS upgrade request: ${host}, ${sandboxId}, ${type}`);

  if (!sandboxId || !["agent", "preview"].includes(type)) {
    socket.destroy();
    return;
  }

  if (type === "agent") {
    getAgentProxy(sandboxId).upgrade(req, socket, head);
  } else {
    getProxy(sandboxId).upgrade(req, socket, head);
  }
});

export default server;
