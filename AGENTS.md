<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Atlas frontend — project context for coding agents

Read this whole file before changing anything. The **backend repo's `AGENTS.md`** (atlas-django-backend) holds the
full picture: what Atlas is, the domain model and the ground rules. If the backend repo is not open next to this one,
ask for it. The recommended setup is both repos cloned into one parent folder and opened together in VS Code.

## What Atlas is (short version)

Atlas (formerly Axion, now ACE Atlas) is the learning platform of ACE, which runs classes for NSW HSC students in
Maths and Economics, Years 10 to 12. It covers:

- course question banks tagged by syllabus, with three tag layers: topic, subtopic and concept;
- teacher moderation, with a "Publish all" for the whole queue (course coordinators);
- Automation (Year 12 Economics coordinators): a coverage map of the bank and batches of new ACE questions that
  AI writes, answers and checks before they go to moderation, and "Write with Claude": a brief for Claude on the web,
  then uploads of its files, checked and imported into moderation;
- student practice by typing, drawing with a pen on an iPad canvas, or uploading a photo, with AI marking that
  highlights mistakes on the student's page;
- AI worked solutions;
- a spoken voice tutor;
- organisations, courses and classes, with Canvas LTI;
- a teaching calendar, an essay bank and a reference-only "Next syllabus" panel.

The product is shown to investors, so the UI must look clean, calm and finished.

## Stack

- **Next 16 (App Router) and React 19.** The React Compiler is on (`reactCompiler: true`). Plain JavaScript and
  JSX, not TypeScript, with the `@/` import alias for `src/`.
- **Next 16 differs from your training data.** Read the docs in `node_modules/next/dist/docs/` (see the block above).
  - Middleware is `src/proxy.js`. It redirects to `/login` when the `auth-token` cookie is missing on protected routes.
- **Tailwind v4.** Theme tokens are defined in `src/app/globals.css`, and components use `ax-*` colour utilities such
  as `bg-ax-page`, `bg-ax-surface`, `border-ax-line`, `text-ax-muted` and `text-ax-dim`.
  - Use these tokens, not raw hex or Tailwind palette colours, so light and dark both work.
- **Themes.** next-themes offers Dark (the default), Light and System. Every screen must look right in both themes.
  - ACE palette: yellow #FECA36, ACE blue #304B9C (used in light mode), light blue #8D9AC4 (used on dark).
- **Other libraries.** SWR for data (`src/lib/fetcher.js`), lucide-react icons, KaTeX via react-markdown with
  remark-math and rehype-katex for maths, perfect-freehand for the canvas, and @dnd-kit for drag and drop.
  - Small shadcn-style primitives live in `src/components/ui/`.

## How data flows

The browser calls **only** this app's own `/api/...` routes. Each `src/app/api/**/route.js` forwards to Django with
`ApiProxy` (`src/app/api/proxy.jsx`), which adds the JWT from the httpOnly `auth-token` cookie. The Django base URL
comes from `DJANGO_BASE_URL` (`src/config/defaults.jsx`).

- A new backend endpoint needs a matching route handler here.
- Follow an existing handler such as `src/app/api/questions/syllabus-plan/route.js`.
- Add `Cache-Control: no-store` for user-specific data.

## Where things are

```
src/app/                 pages (App Router). Key areas:
  dashboard, areas/[slug] (subject area), subjects/[slug]/* (a course: questions, practice, moderation,
  tags, tags/next, calendar, essays, scrape (imports), booklet-solutions, automation, costs, test-log, progress),
  classes/[id]/* (class pages), teacher/*, student, coordinator, canvas, login/signup
src/app/api/             route handlers that proxy to Django
src/components/layout/   AppShell (sidebar nav, breadcrumbs), BaseLayout, BrandMark
src/components/answering HandwritingCanvas (pen input), PencilToolbar
src/components/marking/  marked-answer view, highlights, cost display
src/components/voice/    VoiceTutor; voice pipelines in src/services/voice/
src/components/diagram/  SVG/scene diagram editors (economics scenes are point-and-click, never code)
src/components/automation/ coverage map, batch builder (sets of dot points, sets.js) and tracking for the Automation tab;
                         ShortenPanel: a one-off that shortens the stems of ACE questions written before the length rules;
                         ClaudePanel: briefs, uploads, reports and fix requests for questions written in Claude on the web
src/components/syllabus, tagging, calendar, org, paperImport, bookletImport, questionEditor …
src/lib/                 pure helpers (with tests in src/lib/tests/*.test.mjs)
src/services/ai/svgScene browser scene renderer (the backend has a byte-identical port, keep them in step)
```

## Rules specific to the frontend

- **Plain HTTP on the iPad.** The iPad uses the dev server over the home network, so:
  - `crypto.randomUUID` is unavailable; use `createId()` from `src/lib/utils.js`;
  - `allowedDevOrigins` in `next.config.mjs` must keep `192.168.*.*`;
  - test on the iPad with `next dev`, because auth cookies are `secure` outside development.
- **Hiding is not permission.** Pages may hide things by role, but the backend must enforce access.
- **Don't add back things that were removed on purpose:**
  - MyScript or the old marker UI, and the "use direct marking" option;
  - micro-skills in the moderation or editor tag picker;
  - TikZ code editing for economics diagrams.
- **UI text** is short and plain. Keep the design minimalist: generous spacing, subtle borders (`border-ax-line`),
  muted secondary text, and no gradients or loud colours.
- **Secrets.** Never commit `.env.local`, and never put secrets in `NEXT_PUBLIC_*` variables.

## Running and checking

```bash
npm install
# .env.local:  DJANGO_BASE_URL=http://127.0.0.1:8000   (your local backend; never point local work at production data)
npm run dev                 # http://localhost:3000  (iPad: npx next dev -H 0.0.0.0, open http://<computer-LAN-IP>:3000)
npm run lint
npm run test:text           # unit tests for src/lib
npm run test:diagram        # scene renderer tests
npm run build               # must pass before a PR
```

## Working together

`main` deploys to production.

- Branch from an up-to-date `main` (`feature/…`, `fix/…`) and open a pull request. Never push or force-push `main`.
- A change that spans both repos uses the same branch name in each. Merge the backend PR first.
- `next dev` rewrites the Next.js block at the top of this file. Committing that change is fine.
- If you change something this file describes, update the file in the same PR.
