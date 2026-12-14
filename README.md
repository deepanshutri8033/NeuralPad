# 🧠 NeuralPad

<div align="center">

![License](https://img.shields.io/badge/License-MIT-blue.svg)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-ioredis-DC382D?logo=redis&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-v4-38B2AC?logo=tailwind-css&logoColor=white)

**A modern, cloud-based web IDE and code development workspace built with React 19, Monaco Editor, LangGraph AI Agent, and a Microservices backend architecture.**

[Features](#-features) • [Architecture](#-architecture) • [AI Streaming](#-ai-agent--sse-streaming) • [Tech Stack](#-tech-stack) • [Getting Started](#-getting-started) • [API Gateway](#-api-gateway-endpoints) • [Roadmap](#-roadmap)

</div>

---

## ✨ Features

- 💻 **Monaco Code Editor**: Powered by the same editor engine as VS Code, with syntax highlighting, automatic indentation, multiple languages, and dark mode.
- 📁 **Hierarchical File Explorer**: Create, rename, edit, and organize files and nested folders with an $O(N)$ linear in-memory tree builder.
- 🤖 **LangGraph AI Coding Agent (SSE Streaming)**: Autonomous AI agent (`deepseek/deepseek-chat` via OpenRouter) with 6 Zod-validated filesystem tools that reads, creates, updates, and deletes project files while streaming real-time progress over Server-Sent Events (SSE).
- 💻 **Interactive Real-Time Terminal**: Embedded `@xterm/xterm` terminal powered by `socket.io` and `node-pty` (`backend/services/terminal` on `:8005`) that syncs project files into an isolated workspace directory and runs a live shell (`powershell.exe` / `bash`).
- 👁️ **Sandboxed Live Preview**: Multi-file live preview that inlines linked project CSS and JS into an isolated sandboxed `<iframe>` (`allow-scripts` without `allow-same-origin`) including unsaved editor changes.
- 🔐 **Secure Google OAuth**: Client-side Firebase Google sign-in coupled with server-side Firebase Admin token validation.
- ⚡ **Distributed Sessions & Caching**: Redis-backed centralized session management with automatic TTL expiration and cache-aside invalidation for project listings.
- 🛡️ **API Gateway Architecture**: Single entry-point reverse proxy handling CORS, cookie validation, and identity propagation via `x-user-id` headers.

---

## 🏗️ Architecture

```
                      +---------------------------------------+
                      |       Client / Browser (React 19)     |
                      |    (Vite, Monaco Editor, Tailwind v4) |
                      +---------------------------------------+
                                          |
                      HTTP / SSE          | (withCredentials: true)
                      Port: 8000          v
                      +---------------------------------------+
                      |              API GATEWAY              |
                      |  - Centralized CORS & Cookie Parser   |
                      |  - Session Validation via Redis       |
                      |  - Reverse Proxy (express-http-proxy) |
                      +---------------------------------------+
                        /         |               |          \
      /api/auth (8001) /          |               |           \ /api/ai (8004)
     +-----------------+          |               |            +-----------------+
     |  AUTH SERVICE   |          |               |            |   AI SERVICE    |
     | - Firebase Admin|          |               |            | - LangGraph     |
     | - Google OAuth  |          |               |            | - OpenRouter LLM|
     | - Redis Session |          |               |            | - SSE Streaming |
     +-----------------+          |               |            +-----------------+
               |                  | (x-user-id)   |                     |
               |  /api/project (8002)             | /api/file (8003)    | (IPC via HTTP
               |  +---------------------+         +-------------------+ |  + x-user-id)
               |  |   PROJECT SERVICE   |         |   FILE SERVICE    |<+
               |  | - Project CRUD      |         | - Adjacency List  |
               |  | - Redis Cache-Aside |         | - O(N) In-Memory  |
               |  | - Starred Tracking  |         | - Soft Deletes    |
               |  +---------------------+         +-------------------+
               |             |                              |
               v             v                              v
   +-------------------------------------------------------------------------+
   |                              SHARED LAYER                               |
   |  - Redis (:6379): Distributed Sessions & High-Throughput Cache          |
   |  - MongoDB: Separate databases ('auth', 'project', 'file')              |
   +-------------------------------------------------------------------------+
```

---

## 🔄 AI Agent & SSE Streaming

NeuralPad's AI Assistant (`backend/services/ai`) uses a **LangGraph ReAct-style tool loop** (`StateGraph(MessagesAnnotation)`) connected to the File Service over internal HTTP IPC, streaming real-time execution updates to `AiChat.jsx` over **Server-Sent Events (`text/event-stream`)**:

1. **Frontend (`AiChat.jsx`)**: Sends `POST /api/ai/chat` with `{ projectId, message, history }` using native `fetch()` (`credentials: "include"`, `Accept: "text/event-stream"`), parses `event:` + `data:` SSE frames with line buffering via `response.body.getReader()` + `TextDecoder`, renders animated `ToolBadge` pills (`Created file`, `Updated file`, `Deleted file`, `Created folder`) via `motion/react` `AnimatePresence`, streams assistant replies live, logs `[AiChat SSE]` events to the browser DevTools console, and syncs `Explorer.jsx` + editor tabs in real time.
2. **API Gateway (`:8000`)**: Validates the Redis `session` cookie, injects `x-user-id`, and proxies the stream to the AI Service (`:8004`).
3. **AI Controller (`ai.controller.js`)**: Flushes SSE headers (`Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`), logs `[AI Chat]` / `[AI SSE]` / `[AI Tool]` steps to the terminal, runs `compiledGraph.stream(..., { streamMode: "updates", recursionLimit: 40 })`, and listens for client disconnects (`res.once("close")`).
4. **Empty Workspace Support**: New projects start completely empty so you can create files/folders manually or ask AI Chat to scaffold them at root (`parentId: null`) or nested folders in real time.
5. **SSE Event Protocol**:
   - `start` — Stream initialized
   - `tool_start` — Model invoked a tool (`{ tool, args }`)
   - `folder_created` / `file_created` / `file_updated` / `file_deleted` — File Service mutation completed
   - `tool_result` — Read tool output (`get_tree`, `get_file`)
   - `message` — Assistant text response (`{ content }`)
   - `done` — Final completion signal (`{ success: true, message }`)
   - `error` — Stream-safe error payload if headers were already flushed

---

## 🛠️ Tech Stack

| Domain | Technologies |
|---|---|
| **Frontend** | React 19, Vite, Tailwind CSS v4, Redux Toolkit, React Router v7 |
| **Code Editor** | `@monaco-editor/react` (VS Dark theme, auto-layout, multi-language) |
| **Terminal** | `@xterm/xterm`, `@xterm/addon-fit`, `socket.io`, `socket.io-client`, `node-pty` |
| **Icons & Animations**| Lucide React, Motion (`motion/react`) |
| **AI Agent & Streaming**| LangGraph, LangChain, OpenRouter (`deepseek/deepseek-chat`), Zod, Server-Sent Events (SSE) |
| **API Gateway** | Express 5, `express-http-proxy`, `cors`, `cookie-parser`, `morgan` |
| **Microservices** | Express 5, Node.js (ES Modules) |
| **Authentication** | Firebase Authentication (Client SDK) + Firebase Admin SDK (Backend) |
| **Databases** | MongoDB Atlas (Mongoose 9), Redis (`ioredis`) |
| **DevOps / Container**| Docker, Docker Compose |

---

## 📂 Repository Structure

```bash
NeuralPad/
├── backend/
│   ├── gateway/         # API Gateway (:8000) - Reverse proxy & protect middleware
│   ├── services/
│   │   ├── auth/        # Auth Service (:8001) - Firebase Admin & User models
│   │   ├── project/     # Project Service (:8002) - Project CRUD & Redis caching
│   │   ├── file/        # File Service (:8003) - Adjacency List files & tree builder
│   │   ├── ai/          # AI Service (:8004) - LangGraph agent, tools & SSE chat endpoint
│   │   └── terminal/    # Terminal Service (:8005) - Socket.IO + node-pty workspace shell
│   └── shared/          # Shared Redis client, docker-compose & local-server fallback
├── frontend/            # React 19 + Vite frontend
│   ├── src/
│   │   ├── components/  # ActivityBar, AiChat, BottomPanel, CreateProjectModel, Editor, Explorer, FileBadge, NavBar, Preview, ProjectCard, SideBar, Terminal, TopBar
│   │   ├── pages/       # Dashboard and ProjectPage
│   │   ├── redux/       # userSlice, projectSlice, store
│   │   └── features/    # API integration calls (login, logout, me, project, file)
│   └── firebase.js      # Client Firebase configuration
├── AGENTS.md            # Machine-readable architecture context
├── run-all.bat          # Windows Batch launcher for all services
├── run-all.ps1          # PowerShell launcher for all services
└── README.md
```

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js** (v18+ recommended)
- **Redis** running locally on port `6379` (via Docker or `backend/shared/redis/local-server.js`)
- **MongoDB Atlas** cluster (ensure your current IP is whitelisted in Atlas → Network Access) or local MongoDB on port `27017`

### 2. Start Redis
```bash
cd backend/shared
docker-compose up -d
```
*(Or run the zero-docker fallback: `cd backend/shared/redis && node local-server.js`)*

### 3. Environment Variables
Create `.env` files in each respective directory (excluded from git):

* **`backend/gateway/.env`**:
  ```env
  PORT=8000
  FRONTEND_URL=http://localhost:5173
  AUTH_SERVICE=http://localhost:8001
  PROJECT_SERVICE=http://localhost:8002
  FILE_SERVICE=http://localhost:8003
  AI_SERVICE=http://localhost:8004
  REDIS_URL=redis://localhost:6379
  ```

* **`backend/services/auth/.env`**:
  ```env
  PORT=8001
  MONGODB_URI=your_mongodb_auth_connection_string
  REDIS_URL=redis://localhost:6379
  ```
  *(Requires `serviceAccountKey.json` from Firebase Console)*

* **`backend/services/project/.env`**:
  ```env
  PORT=8002
  MONGODB_URI=your_mongodb_project_connection_string
  REDIS_URL=redis://localhost:6379
  ```

* **`backend/services/file/.env`**:
  ```env
  PORT=8003
  MONGODB_URI=your_mongodb_file_connection_string
  REDIS_URL=redis://localhost:6379
  ```

* **`backend/services/ai/.env`**:
  ```env
  PORT=8004
  MONGODB_URI=your_mongodb_auth_connection_string
  REDIS_URL=redis://localhost:6379
  FILE_SERVICE_URL=http://localhost:8003
  OPENROUTER_API_KEY=your_openrouter_api_key
  ```

* **`backend/services/terminal/.env`**:
  ```env
  PORT=8005
  MONGODB_URI=your_mongodb_terminal_connection_string
  FILE_SERVICE_URL=http://localhost:8003
  REDIS_URL=redis://localhost:6379
  ```

* **`frontend/.env`**:
  ```env
  VITE_FIREBASE_API_KEY=your_firebase_web_api_key
  VITE_SERVER_URL=http://localhost:8000
  VITE_TERMINAL_SERVICE_URL=http://localhost:8005
  ```

### 4. Install Dependencies & Run

Start all services at once on Windows:
```powershell
.\run-all.ps1
# or via Batch / root npm script:
npm start
```

Or run individual services using root npm scripts (`npm run dev:gateway`, `dev:auth`, `dev:project`, `dev:file`, `dev:ai`, `dev:terminal`, `dev:frontend`) or in separate terminals:
```bash
# Run Gateway
cd backend/gateway && npm install && npm run dev

# Run Services (in separate terminals)
cd backend/services/auth && npm install && npm run dev
cd backend/services/project && npm install && npm run dev
cd backend/services/file && npm install && npm run dev
cd backend/services/ai && npm install && npm run dev
cd backend/services/terminal && npm install && npm run dev

# Run Frontend
cd frontend && npm install && npm run dev
```

Open **`http://localhost:5173`** in your browser.

---

## 📡 API Gateway Endpoints

All requests route through the Gateway on port `8000`:

| Method | Endpoint | Service Proxied | Protected? | Description |
|---|---|---|---|---|
| `POST` | `/api/auth/login` | Auth (:8001) | No | Verifies token, sets session cookie |
| `GET` | `/api/auth/logout` | Auth (:8001) | No | Deletes Redis session, clears cookie |
| `GET` | `/api/me` | Gateway (:8000) | **Yes** | Returns authenticated user profile |
| `GET` | `/api/project` | Project (:8002) | **Yes** | Lists all user projects (cached in Redis) |
| `POST` | `/api/project` | Project (:8002) | **Yes** | Creates new project & evicts cache |
| `GET` | `/api/project/starred` | Project (:8002) | **Yes** | Lists starred projects (cached in Redis) |
| `GET` | `/api/project/:id` | Project (:8002) | **Yes** | Gets project details & updates last opened |
| `PATCH`| `/api/project/:id` | Project (:8002) | **Yes** | Toggles starred status & evicts cache |
| `DELETE`| `/api/project/:id`| Project (:8002) | **Yes** | Deletes project & evicts cache |
| `POST` | `/api/file/create-root-folder` | File (:8003) | **Yes** | Initializes root project directory |
| `POST` | `/api/file/create-folder` | File (:8003) | **Yes** | Creates subfolder |
| `POST` | `/api/file/create-file` | File (:8003) | **Yes** | Creates file with language syntax |
| `GET` | `/api/file/tree/:projectId` | File (:8003) | **Yes** | Returns $O(N)$ nested file tree |
| `GET` | `/api/file/:id` | File (:8003) | **Yes** | Gets specific file content |
| `POST` | `/api/file/update/:id` | File (:8003) | **Yes** | Updates file name or editor content |
| `DELETE`| `/api/file/:id` | File (:8003) | **Yes** | Soft-deletes file/folder (`isDeleted: true`) |
| `POST` | `/api/ai/chat` | AI (:8004) | **Yes** | Streams LangGraph agent responses via SSE |

---

## 🗺️ Roadmap

- [x] **AI Assistant Service**: LangGraph agent powered by OpenRouter LLM, integrated with File Service IPC and SSE streaming.
- [x] **Interactive Terminal Service**: Live project-synced shell via `@xterm/xterm`, `socket.io`, and `node-pty` (`:8005`).
- [ ] **Dockerized Terminal Sandboxing**: Isolated per-session Docker containers for untrusted code execution.
- [ ] **Real-time Collaboration**: Multi-cursor editing using CRDTs / Operational Transformation over WebSockets.
- [ ] **Package Manager Integration**: In-browser dependency installation and bundling.

---

## 📄 License
This project is licensed under the MIT License.
