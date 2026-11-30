# AGENTS.md — NeuralPad Machine-Readable Architecture Context

> **For AI Assistants / Agents:** Read this file first to obtain the complete context of **NeuralPad** without spending tokens exploring files, directories, and package configurations.

---

## 1. Quick Topology & Port Matrix

| Service | Port | Path | Database / Connection | Key Responsibilities |
|---|---|---|---|---|
| **API Gateway** | `8000` | `backend/gateway` | Redis (`:6379`) | Entry point, CORS (`localhost:5173`), Redis session check, `x-user-id` header injection, reverse proxy to downstream services (`/api/auth`, `/api/project`, `/api/file`, `/api/ai`). |
| **Auth Service** | `8001` | `backend/services/auth` | MongoDB (`/auth`), Redis | Firebase Admin SDK verification, Google OAuth, User model, session creation (`EX 7 days`). |
| **Project Service**| `8002` | `backend/services/project`| MongoDB (`/project`), Redis | Project CRUD, `projects-${userId}` cache-aside (TTL 24h), cache invalidation on mutations. |
| **File Service** | `8003` | `backend/services/file` | MongoDB (`/file`) | Adjacency list file/folder model, $O(N)$ linear `buildTree` utility, root (`parentId: null`) and nested creation, cascading soft deletes (`isDeleted: true`). |
| **AI Service** | `8004` | `backend/services/ai` | MongoDB (`/auth`), LangGraph, OpenRouter | AI Agent service, LangGraph agent (`graph/graph.js`), LangChain tools (`graph/tools.js`), SSE streaming `/chat`, File Service IPC via `utils/fetchFileApis.js`. |
| **Redis** | `6379` | `backend/shared` | In-memory | Session store (`session-${sessionId}`), Project caching. Supports Docker (`docker compose up -d`) or built-in zero-docker fallback (`backend/shared/redis/local-server.js`). |
| **Frontend** | `5173` | `frontend` | Vite, React 19, Tailwind v4 | Monaco Editor (`vs-dark`), multi-tab file management, VertexAI chat panel (SSE streaming), interactive terminal drawer, recursive file explorer with inline file/folder creation and deletion, sandboxed iframe preview. |

---

## 2. Authentication & Proxy Flow

```
Client (Firebase Popup) -> ID Token -> Gateway (:8000/api/auth/login)
-> Proxies to Auth Service (:8001/login)
-> Verifies token with Firebase Admin
-> Creates/Finds User in MongoDB
-> Generates crypto.randomUUID()
-> Stores session in Redis: key "session-${uuid}" with TTL 604800s
-> Sets HTTP-only cookie: "session=${uuid}"
```

**Downstream Request Flow:**
1. Frontend makes request with `withCredentials: true`.
2. Gateway middleware [`protect.js`](backend/gateway/middleware/protect.js) checks `req.cookies.session` in Redis.
3. If valid, [`proxyWithHeader.js`](backend/gateway/utils/proxyWithHeader.js) proxies request and injects `x-user-id: user._id`.
4. Downstream microservices (`project`, `file`, `ai`) read `req.headers["x-user-id"]` directly without re-verifying auth.

---

## 3. Database Schema Blueprint

### A. Auth Service (`backend/services/auth/models/user.model.js`)
* `firebaseUid` (String, required, unique)
* `name` (String, required)
* `email` (String, required)
* `avatar` (String)

### B. Project Service (`backend/services/project/models/project.model.js`)
* `owner` (ObjectId, ref: User, required)
* `name` (String, required)
* `description` (String)
* `starred` (Boolean, default: false)
* `lastOpenedAt` (Date, default: Date.now)

### C. File Service (`backend/services/file/models/file.model.js`)
* `owner` (ObjectId, ref: User, required)
* `projectId` (ObjectId, ref: Project, required)
* `parentId` (ObjectId, ref: File, default: null) — *Root files/folders have parentId: null*
* `name` (String, required)
* `type` (Enum: `file` | `folder`, required)
* `language` (String, default: "plaintext")
* `extension` (String, default: "")
* `content` (String, default: "")
* `size` (Number, default: 0)
* `isDeleted` (Boolean, default: false)

---

## 4. Crucial Utilities & Algorithms

### File Tree Builder (`backend/services/file/utils/buildTree.js`)
* **Problem Solved:** Prevents $N+1$ recursive database queries.
* **Mechanism:** Single query `File.find({ projectId, isDeleted: false })`.
* Maps items into an in-memory hash map by `_id`. Iterates once to attach child nodes to their respective `parent.children` array in $O(N)$ time.

### Project Cache-Aside (`backend/services/project/controllers/project.controller.js`)
* Reads check Redis `projects-${userId}` first.
* Any mutation (`createProject`, `toggleStar`, `deleteProject`) runs `redis.del('projects-${userId}')` and `redis.del('starred-${userId}')`.

### AI File Service IPC (`backend/services/ai/utils/fetchFileApis.js`)
* Client utility inside AI Service to perform operations on the File Service over HTTP:
  * `createFolder({ projectId, parentId, name, userId })`
  * `createFile({ projectId, parentId, name, content, language, userId })`
  * `updateFile({ fileId, name, content, userId })`
  * `getFile({ fileId, userId })`
  * `getTree({ projectId, userId })`
  * `deleteFile({ fileId, userId })`
* Injects `x-user-id: String(userId)` in requests to satisfy File Service auth requirements.

### LangGraph Agent & SSE Stream (`backend/services/ai/`)
* **Graph**: `StateGraph(MessagesAnnotation)` with `agent` and `tools` (`ToolNode`) nodes in `backend/services/ai/graph/graph.js`.
* **Tools**: LangChain tools defined in `backend/services/ai/graph/tools.js` (`get_tree`, `get_file`, `create_file`, `create_folder`, `update_file`, `delete_file`) validated with `zod`.
* **Streaming Protocol**: Server-Sent Events (`text/event-stream`) emits `start`, `tool_start`, `tool_result`, `message`, `done`, and `error`.
* **Frontend Receiver**: `frontend/src/components/AiChat.jsx` reads SSE chunks in real time.

---

## 5. Frontend State & Component Architecture

* **State Management (`frontend/src/redux/`)**:
  * `userSlice`: Stores `userData` (`_id`, `name`, `email`, `avatar`).
  * `projectSlice`: Stores `projects`, `currentProject`, `starredProjects`.
* **Key Components (`frontend/src/components/`)**:
  * `TopBar.jsx`: VertexAI header brand, project title, segmented `</> Editor` / `👁 Preview` pill switcher, AI chat toggle.
  * `ActivityBar.jsx`: Left navigation icon bar with cyan active brackets (Explorer, VertexAI Chat, Terminal, Settings).
  * `Explorer.jsx`: Tree view with language badges (`FileBadge.jsx`), root & subfolder inline file/folder creation, and delete with safety confirmation modal.
  * `FileBadge.jsx`: Language badges (HTML, CSS, JS, TS, JSON).
  * `Editor.jsx`: Monaco Editor component (`vs-dark`, auto-layout, multi-language syntax).
  * `ProjectPage.jsx`: Multi-tab system with purple active bottom line (`#8b5cf6`), action bar with cyan Save button (`#0284c7`), and live state synchronization.
  * `BottomPanel.jsx`: Collapsible bottom terminal with interactive `user@neuralpad:~$ ` prompt.
  * `AiChat.jsx`: Right-side VertexAI assistant chat drawer connected to `/api/ai/chat` via SSE.
  * `Preview.jsx`: Isolated sandboxed `<iframe>` with `srcDoc={content}`.

---

## 6. Critical Gotchas & Developer Rules

1. **Route Ordering in Microservices**:
   * Always register `app.use("/", router)` before any generic root route in service `index.js` files. Generic `app.get("/")` routes shadow proxy endpoints.
2. **ES Module Imports**:
   * All backend services (`gateway`, `auth`, `project`, `file`, `ai`) use `"type": "module"`. File imports must explicitly include `.js` extension (e.g., `import { buildTree } from "../utils/buildTree.js"`).
3. **Secrets & Git**:
   * Never track `.env` or `serviceAccountKey.json`.
   * Keep `INTERVIEW_PREP.md` local-only (ignored by `.gitignore`).
4. **Proxy Path Stripping**:
   * `express-http-proxy` mounted at `/api/file` strips `/api/file`, forwarding the remainder to the microservice root `/`.
5. **Running All Services Locally**:
   * Use `run-all.bat` (or `run-all.ps1`) from workspace root to launch Redis, Gateway (:8000), Auth (:8001), Project (:8002), File (:8003), AI (:8004), and Frontend (:5173).

---

## 7. Upcoming Roadmap Targets

1. **Interactive Terminal Execution**:
   * Connect `BottomPanel.jsx` to backend execution container or WebSockets + `node-pty`.
2. **Real-time Collaboration**:
   * Multi-cursor editing using CRDTs / Operational Transformation over WebSockets.
3. **Package Manager Integration**:
   * In-browser dependency installation and bundling.
