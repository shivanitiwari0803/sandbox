# Sandbox — Cloud IDE Frontend

A VS Code-inspired browser cloud IDE built with React 18, Vite, JavaScript, Tailwind CSS, Monaco Editor, xterm.js, Socket.IO, and Zustand.

## Features

- **Dashboard (`/`)**: Launch new Kubernetes sandbox pods (`POST /api/sandbox/start`), connect to an existing Sandbox UUID, and manage recent sandboxes stored locally in `localStorage`.
- **IDE (`/sandbox/:sandboxId`)**:
  - **Resizable Multi-Pane Layout**: Drag dividers between Explorer, Editor, Terminal, Live Preview, and AI Assistant.
  - **File Explorer**: Hierarchical tree built from `/list-files`, create files/folders, refresh, dirty indicators.
  - **Monaco Editor**: Multi-tab editor (`vs-dark` theme) with unsaved dot, breadcrumbs, `Ctrl+S` / `Cmd+S` save, and AI change conflict resolution.
  - **Integrated Terminal**: `xterm.js` over `socket.io-client` (`terminal-input` / `terminal-output`) with auto-resize (`FitAddon` + `ResizeObserver`) and reconnect controls.
  - **Live Preview**: Embedded `iframe` pointing to `http://<sandboxId>.preview.localhost` with subpath navigation, desktop/mobile viewport toggle, refresh, and open-in-new-tab.
  - **AI Assistant**: Streams SSE events (`start`, `plan`, `step`, `file`, `done`) from `POST /api/ai/pipeline`, updates the file explorer, syncs open tabs, and refreshes preview.
- **Status Bar, Toasts & Pod Recovery**: Real-time socket/save status, toast notifications, and pod startup loader with manual retry.

## Setup & Run

```bash
cp .env.example .env
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Environment Variables

See `.env.example`:

- `VITE_SANDBOX_API_URL` (default: `/api/sandbox`, proxied by Vite to `http://localhost/api/sandbox`)
- `VITE_AI_API_URL` (default: `/api/ai`, proxied by Vite to `http://localhost/api/ai`)
- `VITE_AGENT_URL_TEMPLATE` (default: `http://{sandboxId}.agent.localhost`)
- `VITE_PREVIEW_URL_TEMPLATE` (default: `http://{sandboxId}.preview.localhost`)
- `VITE_SOCKET_URL_TEMPLATE` (default: `http://{sandboxId}.agent.localhost`)
