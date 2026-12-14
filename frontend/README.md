# NeuralPad Frontend

React 19 + Vite web IDE client for **NeuralPad**, styled with Tailwind CSS v4 and powered by Monaco Editor, Redux Toolkit, Firebase Authentication, and an SSE-streaming AI Chat panel.

## Key Modules (`src/`)

- **`pages/`**
  - `Dashboard.jsx` — Google OAuth sign-in, recent/starred project listings, project creation/deletion.
  - `ProjectPage.jsx` — Full IDE workspace with multi-tab editor, `Save` action bar, live Explorer/tab synchronization, sandboxed preview, terminal drawer, and AI chat drawer.
- **`components/`**
  - `Explorer.jsx` & `FileBadge.jsx` — Recursive file/folder tree with inline root & subfolder creation, language badges, and delete confirmation modal.
  - `Editor.jsx` — `@monaco-editor/react` (`vs-dark`) code editor.
  - `Preview.jsx` — Sandboxed `<iframe>` (`allow-scripts allow-forms allow-modals allow-popups`, without `allow-same-origin`) that bundles project HTML, CSS, and JS files (including unsaved editor edits) into `srcDoc`.
  - `AiChat.jsx` — VertexAI Chat drawer streaming `POST /api/ai/chat` via `fetch` `ReadableStream`, rendering animated `ToolBadge` pills (`motion/react`) and live assistant replies.
  - `Terminal.jsx` & `BottomPanel.jsx` — Interactive `@xterm/xterm` + `@xterm/addon-fit` terminal connected via `socket.io-client` to the Terminal Service (`:8005`) with live resize and connection status.
  - `TopBar.jsx`, `ActivityBar.jsx`, `NavBar.jsx`, `SideBar.jsx`, `ProjectCard.jsx`, `CreateProjectModel.jsx`.
- **`redux/`** — `store.js`, `userSlice.js`, `projectSlice.js`.
- **`features/`** & **`utils/`** — Axios client (`withCredentials: true`) and API wrappers (`login.js`, `logout.js`, `me.js`, `project.js`, `file.js`).

## Environment Variables (`frontend/.env`)

```env
VITE_FIREBASE_API_KEY=your_firebase_web_api_key
VITE_SERVER_URL=http://localhost:8000
VITE_TERMINAL_SERVICE_URL=http://localhost:8005
```

## Scripts

```bash
npm install
npm run dev      # Start Vite dev server on http://localhost:5173
npm run build    # Production build into dist/
npm run lint     # Run ESLint
```
