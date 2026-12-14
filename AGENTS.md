# AGENTS.md — NeuralPad Machine-Readable Architecture Context

> **For AI Assistants / Agents:** Read this file first to obtain the complete context of **NeuralPad** without spending tokens exploring files, directories, and package configurations.

---

## 1. Quick Topology & Port Matrix

| Service | Port | Path | Database / Connection | Key Responsibilities |
|---|---|---|---|---|
| **API Gateway** | `8000` | `backend/gateway` | Redis (`:6379`) | Entry point, CORS (`localhost:5173`), Redis session check, `x-user-id` header injection, reverse proxy to downstream services (`/api/auth`, `/api/project`, `/api/file`, `/api/ai`). |
| **Auth Service** | `8001` | `backend/services/auth` | MongoDB (`/auth`), Redis | Firebase Admin SDK verification, Google OAuth, User model, session creation (`EX 7 days`). |
| **Project Service**| `8002` | `backend/services/project`| MongoDB (`/project`), Redis | Project CRUD, `projects-${userId}` and `starred-${userId}` cache-aside (TTL 24h), cache invalidation on mutations. |
| **File Service** | `8003` | `backend/services/file` | MongoDB (`/file`) | Adjacency list file/folder model, $O(N)$ linear `buildTree` utility, root (`parentId: null`) and nested creation, cascading soft deletes (`isDeleted: true`). |
| **AI Service** | `8004` | `backend/services/ai` | MongoDB (`/auth`), LangGraph, OpenRouter | AI Agent service (`deepseek/deepseek-chat`), LangGraph agent (`graph/graph.js`), LangChain tools (`graph/tools.js`), SSE streaming `POST /chat`, File Service IPC via `utils/fetchFileApis.js`. |
| **Terminal Service** | `8005` | `backend/services/terminal` | `node-pty`, `socket.io`, File Service IPC | Spawns per-socket PTY shells (`powershell.exe`/`bash`) inside `os.tmpdir()/vertex-ai/<projectId>` after syncing project files from File Service (`:8003`). |
| **Redis** | `6379` | `backend/shared` | In-memory | Session store (`session-${sessionId}`), Project caching. Supports Docker (`docker compose up -d`) or built-in zero-docker fallback (`backend/shared/redis/local-server.js`, in-memory `Map` supporting `PING`/`SET`/`GET`/`DEL`/`INFO`/`COMMAND`/`QUIT`, without TTL expiry). |
| **Frontend** | `5173` | `frontend` | Vite, React 19, Tailwind v4 | Monaco Editor (`vs-dark`), multi-tab file management, VertexAI chat panel (`fetch` `ReadableStream` SSE client), interactive xterm.js terminal drawer, recursive file explorer with inline file/folder creation and deletion, sandboxed iframe preview. |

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
1. Frontend makes request with `withCredentials: true` (Axios) or `credentials: "include"` (`fetch` for SSE).
2. Gateway middleware [`protect.js`](backend/gateway/middleware/protect.js) checks `req.cookies.session` in Redis.
3. If valid, [`proxyWithHeader.js`](backend/gateway/utils/proxyWithHeader.js) proxies request and injects `x-user-id: user._id`.
4. Downstream microservices (`project`, `file`, `ai`) read `req.headers["x-user-id"]` directly without re-verifying auth.

---

## 3. Database Schema Blueprint

### A. Auth Service (`backend/services/auth/models/user.model.js`)
* `firebaseUid` (String, required, unique, trim)
* `name` (String, required, trim)
* `email` (String, required, unique, trim, lowercase)
* `avatar` (String, default: `""`)
* `timestamps: true`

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
* **Mechanism:** Single query `File.find({ projectId, owner: userId, isDeleted: false })`.
* Maps items into an in-memory hash map by `_id`. Iterates once to attach child nodes to their respective `parent.children` array in $O(N)$ time.

### Project Cache-Aside (`backend/services/project/controllers/project.controller.js`)
* Reads check Redis `projects-${userId}` (or `starred-${userId}`) first.
* Any mutation (`createProject`, `toggleStar`, `deleteProject`) runs `redis.del('projects-${userId}')` and `redis.del('starred-${userId}')` as applicable.

### AI File Service IPC (`backend/services/ai/utils/fetchFileApis.js`)
* Client utility inside AI Service to perform operations on the File Service (`FILE_SERVICE_URL`, default `http://localhost:8003`) over HTTP:
  * `createFolder({ projectId, parentId, name, userId })`
  * `createFile({ projectId, parentId, name, content, language, userId })`
  * `updateFile({ fileId, name, content, userId })`
  * `getFile({ fileId, userId })`
  * `getTree({ projectId, userId })`
  * `deleteFile({ fileId, userId })`
* Injects `x-user-id: String(userId)` in requests to satisfy File Service ownership & auth requirements.

### LangGraph Agent & SSE Streaming (`backend/services/ai/`)
* **LLM (`utils/llm.js`)**: `ChatOpenRouter` configured with `deepseek/deepseek-chat`, `temperature: 0`, `maxTokens: 8192`.
* **Graph (`graph/graph.js`)**: `StateGraph(MessagesAnnotation)` with `agent` and `tools` (`ToolNode`) nodes:
  * `__start__` → `agent` → conditional edge `shouldContinue` → `"tools"` (if `AIMessage.tool_calls?.length`) or `"__end__"`; `"tools"` loops back to `"agent"`.
  * Context sliding via `getRecentMessages`: keeps `max_messages = 12`, preserving the first `HumanMessage` if truncated out.
* **Tools (`graph/tools.js`)**: 6 LangChain tools validated with `zod`: `get_tree`, `get_file`, `create_file` (`parentId: string | null`), `create_folder` (`parentId: string | null`), `update_file`, `delete_file`. Each tool logs `[AI Tool]` activity to the AI Service terminal.
* **SSE Controller (`controllers/ai.controller.js`)**:
  * `POST /chat` validates `projectId` and `message`, logs `[AI Chat]` & `[AI SSE]` events to the AI Service terminal, reads `req.headers["x-user-id"]`, and slices client `history` to the last `6` messages via `buildHistory`.
  * Sets SSE headers: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`, and calls `res.flushHeaders?.()`.
  * Streams `compiledGraph.stream({ messages }, { streamMode: "updates", recursionLimit: 40 })` and handles abrupt client disconnects via `res.once("close", ...)`.
  * **Emitted SSE Events (`event: <type>\ndata: <json>\n\n`)**:
    * `start`: `{ success: true, message: "AI started" }`
    * `tool_start`: `{ tool, args }`
    * Tool mutation operations (when `result.operation` is present): `folder_created`, `file_created`, `file_updated`, `file_deleted`
    * `tool_result`: raw content for non-mutation tools (e.g. `get_tree`, `get_file`)
    * `message`: `{ content }`
    * `done`: `{ success: true, message: finalMessage || "Done" }`
    * `error`: `{ success: false, message }` (sent over SSE if headers already sent, else HTTP 500 JSON)
* **Frontend SSE Client (`frontend/src/components/AiChat.jsx`)**:
  * Uses `fetch(`${import.meta.env.VITE_SERVER_URL}/api/ai/chat`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Accept: "text/event-stream" } })` instead of native `EventSource` (which only supports `GET`) or Axios (which buffers full responses).
  * Reads incremental chunks with `response.body.getReader()` + `TextDecoder`, buffering partial lines across chunks, parsing both `event:` and `data:` SSE frames, logging `[AiChat SSE]` events to the browser DevTools console, and notifying `ProjectPage.jsx` (`onFileMutation`) to refresh `Explorer.jsx` and open/sync editor tabs in real time.

---

## 5. Frontend State & Component Architecture

* **State Management (`frontend/src/redux/`)**:
  * `userSlice`: Stores `userData` (`_id`, `name`, `email`, `avatar`).
  * `projectSlice`: Stores `projects` and `currentProject` (`starredProjects` is managed as local `useState` in `Dashboard.jsx`).
* **Key Components (`frontend/src/components/`)**:
  * `TopBar.jsx`: VertexAI header brand, project title, segmented `</> Editor` / `👁 Preview` pill switcher, AI chat toggle.
  * `ActivityBar.jsx`: Left navigation icon bar with cyan active brackets (Explorer, VertexAI Chat, Terminal, Settings).
  * `Explorer.jsx`: Tree view with language badges (`FileBadge.jsx`), root & subfolder inline file/folder creation, and delete with safety confirmation modal.
  * `FileBadge.jsx`: Language badges (HTML, CSS, JS, TS, JSON).
  * `Editor.jsx`: Monaco Editor component (`vs-dark`, auto-layout, multi-language syntax).
  * `ProjectPage.jsx`: Multi-tab system with purple active bottom line (`#8b5cf6`), action bar with cyan Save button (`#0284c7`), keeps newly created projects empty (no starter auto-seeding), passes `projectId={id}` and `onFileMutation` to `AiChat`, and syncs Explorer + open tabs in real time.
  * `BottomPanel.jsx` & `Terminal.jsx`: Collapsible bottom terminal drawer powered by `@xterm/xterm`, `@xterm/addon-fit`, and `socket.io-client` connected directly to `VITE_TERMINAL_SERVICE_URL` (`:8005`).
  * `AiChat.jsx`: Right-side VertexAI assistant chat drawer connected to `POST /api/ai/chat` via `fetch` SSE streaming, handling live `onEvent` updates (`message` streams into the active assistant bubble; `file_created`, `file_updated`, `file_deleted`, `folder_created` render animated `ToolBadge` pills via `motion/react` `AnimatePresence` and are excluded from API `history`).
  * `Preview.jsx`: Isolated sandboxed `<iframe>` (`sandbox="allow-scripts allow-forms allow-modals allow-popups"`, without `allow-same-origin`) that bundles project `.html`, `.css`, and `.js` files from `getTree(projectId)` + unsaved `openTabs` edits into `srcDoc` by inlining `<link rel="stylesheet">` and `<script src="...">` references.

---

## 6. Critical Gotchas & Developer Rules

1. **Route Ordering in Microservices**:
   * Always register `app.use("/", router)` before any generic root route in service `index.js` files. Generic `app.get("/")` routes shadow proxy endpoints.
2. **ES Module Imports**:
   * All backend services (`gateway`, `auth`, `project`, `file`, `ai`) use `"type": "module"`. File imports must explicitly include `.js` extension (e.g., `import { buildTree } from "../utils/buildTree.js"`).
3. **Secrets & Git**:
   * Never track `.env` or `serviceAccountKey.json`.
   * Keep `INTERVIEW_PREP.md` local-only (ignored by `.gitignore`).
4. **Proxy Path Stripping & SSE Buffering**:
   * `express-http-proxy` mounted at `/api/file` or `/api/ai` strips the mount prefix, forwarding the remainder to the microservice root `/`.
   * Keep `X-Accel-Buffering: no` and `Cache-Control: no-cache, no-transform` on SSE endpoints so proxies don't buffer streamed events until completion.
5. **Auth Logout Method**:
   * `backend/services/auth/routes/auth.route.js` registers both `GET /logout` and `POST /logout` to match `frontend/src/features/logout.js` (`POST /api/auth/logout`).
6. **Known Quirks**:
   * `backend/services/project/controllers/project.controller.js` looks up `getProjectById`, `toggleStar`, and `deleteProject` by `_id` without an `owner: userId` filter.
7. **MongoDB Atlas IP Whitelist**:
   * Auth, Project, File, and AI services fail on startup (`MongooseServerSelectionError` / `ReplicaSetNoPrimary`) if the current public IP is not whitelisted in MongoDB Atlas Network Access or if the free-tier cluster is paused.
8. **Running All Services Locally**:
   * Use `run-all.bat` (or `run-all.ps1`) from workspace root to launch Redis, Gateway (:8000), Auth (:8001), Project (:8002), File (:8003), AI (:8004), and Frontend (:5173).
