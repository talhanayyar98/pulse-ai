# Pulse

A keyboard-first task manager that installs as a desktop app on macOS and works on mobile: Kanban board, week planner and month calendar, with reminders that arrive even when the app is closed.

Built with Next.js (App Router), TypeScript, Tailwind CSS v4, Motion and Serwist.

## Requirements

- Node.js 24+ (`.nvmrc` pins the major version)
- npm 11+
- MongoDB 6+ on `127.0.0.1:27017`: `docker compose up -d` starts one, or use an existing local install (e.g. Homebrew `mongodb-community`)

## Local setup

```bash
npm install
cp .env.example .env.local
# put a secret in AUTH_SECRET:  openssl rand -base64 32
docker compose up -d   # skip if MongoDB already runs locally
npm run dev            # http://localhost:3000
```

Create an account with an email and a password, or sign in with **Continue as dev user**. That button appears when `AUTH_DEV_LOGIN=true`; never enable it in production.

The service worker is **disabled in `npm run dev`** so cached files never hide code changes. To try the installable, offline-capable app, run a production build:

```bash
npm run build
npm start              # http://localhost:3000
```

### Environment variables

Every variable is listed and explained in [`.env.example`](.env.example).

| Variable                                 | Purpose                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| `MONGODB_URI`                            | MongoDB connection string                                                            |
| `AUTH_SECRET`                            | Encrypts session cookies (`openssl rand -base64 32`)                                 |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`  | Google sign-in; the button only shows when both are set                              |
| `AUTH_URL`                               | Where people reach Pulse; password reset links start with it (default: localhost)    |
| `AUTH_TRUST_HOST`                        | `true` when you run `npm start` yourself (locally or behind a proxy)                 |
| `AUTH_DEV_LOGIN`                         | `true` enables the one-click dev user for local work and e2e tests                   |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Web Push keys (`npx web-push generate-vapid-keys`); without them no push is sent     |
| `VAPID_SUBJECT`                          | Contact for push services: a real `mailto:` address or an `https` URL                |
| `CRON_SECRET`                            | Enables `GET /api/cron/tick` for hosts without a worker process                      |
| `GEMINI_API_KEY`                         | Google Gemini writes the chat's replies; without it a stand-in answers               |
| `GEMINI_MODEL`                           | Which Gemini model answers (default `gemini-3.5-flash-lite`)                         |
| `GEMINI_EMBEDDING_MODEL`                 | Which Gemini model embeds tasks for the chat's search (default `gemini-embedding-2`) |

### Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services** → **Credentials**, create an **OAuth client ID** of type **Web application**.
2. Add the authorised redirect URI `http://localhost:3000/api/auth/callback/google` (plus your production origin's equivalent later).
3. Put the client ID and secret in `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`, then restart the dev server.

### Email and password

- **Accounts:** signing up takes a name, an email, a password (8+ characters, at least one special), a date of birth (13 or older) and what you study or do for work. An email that anyone already uses, Google users included, is refused. Emails aren't confirmed yet, so a Google sign-in is never joined to a password account: signing in with Google using a password account's email opens a separate account.
- **Passwords** are hashed with Node's scrypt (`src/lib/server/auth/passwords.ts`). An email gets 5 sign-in tries per 15 minutes; the counts are kept in memory.
- **Reset links** work once, for 30 minutes, and a new one cancels the last. Only a SHA-256 hash of the token is stored (`password_resets`). A reset doesn't sign out other devices.
- **Reset emails** go out through the mail server in `SMTP_HOST`, `SMTP_USER` and `SMTP_PASSWORD` (`src/lib/server/auth/reset-mail.ts`). Without one, the link is printed in the server console in development, and nothing is sent in production. Set `AUTH_URL` in production: the links start with it.

To send them from a Gmail account:

1. Turn on [2-Step Verification](https://myaccount.google.com/signinoptions/twosv), then create an [app password](https://myaccount.google.com/apppasswords).
2. In `.env.local`, set `SMTP_HOST=smtp.gmail.com`, `SMTP_USER` to the Gmail address and `SMTP_PASSWORD` to the app password, then restart the server.

## Scripts

| Script                     | What it does                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------- |
| `npm run dev`              | Dev server (Turbopack) with the chat socket, through the custom server in `src/server/index.ts`         |
| `npm run build`            | Production build, including the service worker                                                          |
| `npm start`                | Serve the production build with the chat socket (`PORT`, default 3000)                                  |
| `npm run worker`           | The reminder worker: sends due reminders, logs overdue tasks                                            |
| `npm run typecheck`        | Generate route types, then `tsc --noEmit`                                                               |
| `npm run lint`             | ESLint, zero warnings allowed                                                                           |
| `npm run format`           | Prettier (with Tailwind class sorting)                                                                  |
| `npm test`                 | Vitest unit tests (no database needed)                                                                  |
| `npm run test:integration` | Vitest tests against MongoDB (throwaway `pulse_test` database)                                          |
| `npm run test:e2e`         | Playwright smoke test: builds, serves on port 3100, uses `pulse_e2e` (full Chromium, new headless mode) |
| `npm run check`            | typecheck + lint + format check + unit tests                                                            |
| `npm run icons`            | Regenerate every app icon from `assets/brand/*.svg`                                                     |

Integration and e2e tests need MongoDB running. First Playwright run on a new machine: `npx playwright install chromium`. The smoke test simulates a push with the Chrome DevTools Protocol and runs the reminder jobs through `/api/cron/tick`, so it needs neither VAPID keys nor a worker.

## Using the board

| Action                     | Mouse / trackpad    | Touch                 | Keyboard                                                          |
| -------------------------- | ------------------- | --------------------- | ----------------------------------------------------------------- |
| New task                   | **New task** button | Round **+** button    | `N`                                                               |
| Search tasks, switch views | **Search** button   | Search icon           | `⌘K` / `Ctrl+K`                                                   |
| Switch views               | Sidebar             | Bottom bar            | `1` Board, `2` Week, `3` Month                                    |
| Move between tasks         |                     |                       | Arrow keys on a focused card (see below)                          |
| Open a task                | Click the card      | Tap the card          | `Tab` to the card, `Enter`                                        |
| Move or reorder a task     | Drag the card       | Long-press, then drag | `Space` to lift, arrows to move, `Space` to drop, `Esc` to cancel |
| Complete a task            | Drag it to **Done** | Long-press, then drag | As above, or **Complete** in the task drawer                      |
| Close the palette / drawer | Click outside       | Tap outside           | `Esc`                                                             |
| Open or close the chat     | Chat bubble         | Chat button above +   | `C`                                                               |

**Arrow keys** move focus between tasks once one is focused (`Tab` to it): `↑` `↓` within a column, `←` `→` to the next column that has tasks, at the same position or the nearest one. They work the same in Week and Month, with days in place of columns; in Week, the **Unscheduled** tray runs left to right, and `↓` goes from it to the first day with tasks. While a task is lifted with `Space`, the arrows move it instead. `1` `2` `3` work anywhere except while typing or with a dialog open; the sidebar shows them next to each view. `C` follows the same rules as `N`.

**Completing a task** (the round **Complete** check at the top of the task drawer, choosing Done in its status menu, or dropping a card on **Done**) sets off a small burst of confetti. Unticking **Complete** reopens the task in **To Do**.

**Quick add** (`N` or **New task**) takes a title, then a due date and priority by click: **Today**, **Tomorrow**, **Next week** or any date from the picker, an optional time (**Add time**), and Low / Medium / High / Urgent. A line at the bottom sums up what will be added. Typing still works too: `#label` adds a label and `!low` / `!med` / `!high` / `!urgent` sets the priority, e.g. `Pay rent #home !urgent`; each turns into a chip once you type the space after it. New tasks can't be due on a day that has passed (or at a time already gone today).

- **Backlog** starts folded into a narrow rail at the left of the board, showing its count. Click it (or `Tab` to it and press `Enter`) to slide it open; the arrow in its header folds it away again. It opens folded on each visit, and you can drop a card on the rail to move it to the Backlog.

- **Filters** (above the board): All / This week / This month, plus priority and label chips. "This week" means planned for this week _or_ due this week; "This month" includes everything in this week. Overdue tasks always show. Filters are remembered on each device.
- **Done** shows the last 7 days; older completed tasks fold into a toggle at the bottom of the column.
- **Overdue** cards get a pulsing rose edge, and the count appears next to the Board title, on the Board nav item and, when the app is installed, on its Dock icon. Tasks due within 24 hours show their date in amber.
- **Notifications** (the bell, top of the sidebar or mobile top bar): reminders that were sent (the last 30 days), overdue tasks, tasks due within 24 hours, tasks in progress for 7+ days, and tasks finished in the last 24 hours. Reminders come from the server; the rest are worked out on the device from your tasks. The red count shows what arrived since you last opened the panel; opening it clears the count, and items stay highlighted until you open them or **Mark all as read**. Seen/read state is kept per device and cleared on sign-out.

## Reminders

Reminders arrive as system notifications even when Pulse is closed, and as a toast plus an entry in the bell while it's open.

### Setting them

- Every task with a due date gets your **default reminders** (out of the box: 1 hour before). Change them in **Settings → Reminders**; tasks that use the defaults follow the change.
- In the task drawer, **Remind** has a toggle per lead time: _Due time, 5 min, 15 min, 30 min, 1 hr, 2 hr, 1 day, 2 days, 1 wk_ (for all-day tasks: _On the day, 1 day, 2 days, 1 wk_). Changing them gives the task its own reminders; **Use my defaults** goes back.
- **At a set time** adds a reminder for an exact moment. It doesn't need a due date. On a repeating task it moves with each occurrence (the evening before stays the evening before).
- Up to five reminders per task. Under the toggles the drawer shows when the next one fires.
- **All-day tasks** are reminded relative to a time on their day, 9:00 AM unless you change it in Settings: _On the day_ is 9:00 AM, _1 day before_ is 9:00 AM the day before, and _1 hr_ is 8:00 AM.
- Days and weeks keep the time on the clock across daylight-saving changes; minutes and hours are exact.
- The **time zone** reminders are worked out in is saved to your account from the first device you use. Settings shows it, and offers to switch when the device you're on is elsewhere.

### What happens to them

- Changing the due date moves its reminders. Finishing or deleting a task cancels them; a repeating task's next occurrence gets its own.
- A reminder set for a time that has already passed doesn't fire. An edit made offline before a reminder's time still reminds you once it syncs, up to 12 hours late; after that it's dropped.
- Clicking a notification opens Pulse on that task: in the window that's already open, or a new one.

### Turning on notifications on a device

Pulse asks at the moment it's useful: after you give a task a reminder, a card offers **Turn on notifications**. It's also in **Settings → Notifications** and in the drawer. The browser's own permission prompt appears when you click (Safari requires that).

- Each browser or installed app is a separate device. Signing out turns notifications off on that device.
- **Chrome / Edge on macOS:** notifications arrive while Chrome is running, even with no Pulse window open. If Chrome has fully quit, they appear the next time it starts. macOS must allow notifications from Chrome (System Settings → Notifications).
- **Safari on macOS (Sonoma or later):** works in Safari and in a Safari web app (**Add to Dock**). Each has its own permission.
- **iPhone / iPad:** only in the installed app: Share → **Add to Home Screen**, open it from there, then turn notifications on.
- **Blocked by mistake?** Allow notifications for the site in the browser's site settings, then reload.

### Running it locally

1. Generate VAPID keys once and put them in `.env.local` with a real contact:

   ```bash
   npx web-push generate-vapid-keys
   # VAPID_PUBLIC_KEY=…  VAPID_PRIVATE_KEY=…  VAPID_SUBJECT=mailto:you@example.com
   ```

2. Push needs the service worker, which only runs in a production build: `npm run build && npm start`.
3. In a second terminal, start the worker: `npm run worker`. It checks for due reminders every 20 seconds and logs what it sends.
4. Open http://localhost:3000, turn on notifications, and give a task a reminder **At a set time** a minute or two ahead.

Without VAPID keys everything still works except the system notification: reminders reach the bell and appear as toasts while Pulse is open. In `npm run dev` there is no service worker, so Settings says the browser can't receive notifications.

## Deploying

Pulse is two processes from this repository, plus MongoDB:

| Process | Command          | Does                                                         |
| ------- | ---------------- | ------------------------------------------------------------ |
| web     | `npm start`      | The app, its API and the chat socket (after `npm run build`) |
| worker  | `npm run worker` | Sends due reminders every 20 s; logs overdue tasks every min |

The recommended setup is both processes on a host that keeps them running (Railway, Fly.io or a small VPS), with MongoDB on Atlas's free tier:

1. Create a MongoDB Atlas cluster and put its connection string in `MONGODB_URI`.
2. Set the same environment on both processes: `MONGODB_URI`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, the Google sign-in pair, and the three `VAPID_*` values. Don't set `AUTH_DEV_LOGIN`. The web process also takes `GEMINI_API_KEY` (and `GEMINI_MODEL`, if you want another model) for the chat.
3. Web: build with `npm ci && npm run build`, start with `npm start`. Worker: `npm ci`, start with `npm run worker`. The worker reads `.env.local` only if one exists; on a host, environment variables do the job.
4. Serve the web process over HTTPS (push, service workers and installing all need it) and add `https://<your domain>/api/auth/callback/google` to the Google OAuth client.

Running two copies of the worker (for example during a deploy) is safe: each reminder is claimed by exactly one of them. Run **one** web process, though: the chat keeps who's online and the reply under way in memory, so a second copy wouldn't see the first one's chats. The host must pass WebSocket upgrades through to it (Railway, Fly.io and nginx with `proxy_set_header Upgrade` all do).

**Without a worker process** (for example Vercel Hobby, whose own cron runs at most once a day): set `CRON_SECRET` and have an external scheduler such as cron-job.org call `GET /api/cron/tick` every minute with the header `Authorization: Bearer <CRON_SECRET>`. Reminders then arrive up to a minute late, and depend on that service. The chat doesn't work on Vercel at all: it needs the long-running web process.

## Planning the week and month

| Action                 | Mouse / trackpad                                              | Touch                                                       | Keyboard                                                                  |
| ---------------------- | ------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| Give a task a day      | Drag it from **Unscheduled** (Week) onto a day                | Long-press, then drag                                       | `Space` to lift, arrows to choose a day, `Space` to drop, `Esc` to cancel |
| Move it to another day | Drag it (Week or Month)                                       | Long-press, then drag                                       | As above; in Month `←` `→` move a day and `↑` `↓` a week                  |
| Clear its date         | Drag it back onto **Unscheduled** (Week)                      | Long-press, then drag                                       | As above                                                                  |
| Add a task on a day    | **+** on the day (Week), or click a day's empty space (Month) | **+** on the day (Week), or tap a day, then **Add** (Month) | `Tab` to the day's add button, `Enter`                                    |
| Change week or month   | **‹** / **Today** / **›** above the days                      | Same                                                        | Same                                                                      |

- Weeks start on the day you choose in **Settings** (the sliders icon by your avatar, or search "Settings" with `⌘K`): Monday, Sunday or Saturday. It's saved to your account, so every device agrees, and the board's "This week" filter follows it.
- Dropping a timed task keeps its time of day; an all-day or undated task becomes due all day.
- **Unscheduled** lists open tasks without a date: planned for this week first, then this month, then the rest.
- Week and Month keep your place when you switch between them. On wide screens the month fills the window, however tall it is; each day shows as many tasks as fit, and **+N more** beside the date opens that week.
- You can add tasks only on today or later: past days have no **+**, though you can still drag a task onto one.
- Times read on a 12-hour clock everywhere (9:15 AM), and the time pickers use hour, minute and AM/PM whatever clock your device uses.

### Repeating tasks

- In the task drawer, **Repeat** sets a task to repeat weekly on chosen weekdays or monthly on chosen days of the month, every 1 to 12 weeks or months. A day past the end of a shorter month (say the 31st) falls on its last day.
- A repeat needs a due date: choosing one for an undated task makes it due today, and clearing the date ends the repeat.
- A repeating task has one real task at a time. Completing it (in the drawer, or by dragging it to Done) adds the next one to To Do with its subtasks unticked. If you complete it late, the next one is scheduled from today rather than in the past. Reopening the completed task takes that next one back, as long as you haven't changed it.
- Upcoming repeats appear as dashed chips in Week and Month; clicking one opens the current task.
- Dates are worked out in your local time, so "Mondays 9:00 AM" stays at 9:00 AM when the clocks change.

## Assistant chat

The chat bubble (bottom right on desktop, above the **+** on phones, or `C`) opens a conversation with the Pulse assistant. It talks to the server over a WebSocket, and the conversation is saved to your account, so it's there after a reload and in every tab and device you have it open in. Replies are written by Google Gemini and stream in as they're written.

**What it knows:** what Pulse is and how to use it, the date and time where you are (from the time zone in your settings), the day your weeks start, and **your tasks**. So you can ask "What's due this week?", "What's overdue?", "Plan my day" or "When did I renew the car insurance?". It answers from your tasks only: if it can't find something, it says so rather than guess. It can't change tasks; it tells you how to in Pulse. Its replies use simple Markdown: lists, bold, links and code (no images).

**How it finds your tasks** (retrieval-augmented generation, `src/lib/server/rag/`). With every message the server builds a digest of your tasks for the model, within about 16,000 characters:

1. **Counts** of every column, overdue tasks and tasks due today. These are always complete.
2. **Open tasks grouped by when they're due:** Overdue, Today, Later this week, Next week, Later, and No due date. The grouping is worked out on the server in your time zone and from your first day of the week, so the model never does date sums. Each task shows its column, priority, due date and time, repeat, labels, subtasks (naming up to five still to do) and the first 200 characters of its description.
3. **What you completed in the last 14 days.**
4. **A search of everything else**, only when not every task fits: older completed tasks, and open ones the budget cut. Each task's words (title, labels, description and subtask titles, but not its column or dates) are turned into a vector by Gemini's embedding model and kept in the `task_embeddings` collection. A task is embedded again only when those words change. The person's last two messages are embedded the same way, and the 8 closest tasks by cosine similarity are added to the digest. The comparison runs in Node over that person's vectors, so it works on any MongoDB, local included (Atlas Vector Search would take over for far larger collections).

A long history is embedded at most 200 tasks per message, open tasks first, so it catches up over a few messages rather than holding up one reply. If the search fails (Gemini busy or over its quota), the reply still goes out without it, and the model is told it couldn't check the rest. Embeddings of deleted tasks are removed with the next search.

### Connecting Gemini

1. Create an API key in [Google AI Studio](https://aistudio.google.com/apikey) (the free tier is enough to try it).
2. Put it in `GEMINI_API_KEY` in `.env.local` and restart `npm run dev`. The server logs `chat: replies come from Gemini (gemini-3.5-flash-lite), task search from gemini-embedding-2`.
3. Optionally, set `GEMINI_MODEL` to another model id from [Gemini's model list](https://ai.google.dev/gemini-api/docs/models). `GEMINI_EMBEDDING_MODEL` picks the embedding model, but the search writes its texts the way `gemini-embedding-2` asks (`title: … | text: …` for tasks, `task: search result | query: …` for questions), so keep the default unless you know another model reads that form. Changing the embedding model embeds every task again, a few hundred per message.

Without a key the chat still works: a stand-in on the server (`src/lib/server/chat/responder.ts`) streams back a short preview note quoting your message, and the server logs that it's using it. The e2e tests always use the stand-in, whatever `.env.local` says.

Good to know about the free tier: its limits are low and shared by everyone using the server (they're per Google Cloud project, and the daily ones reset at midnight Pacific time), and Google may use what's sent to improve its products. What's sent is each message, the recent conversation and your tasks' titles, descriptions, labels and dates. Don't keep anything private in tasks you ask about; a key from a project with billing turned on avoids both. A message costs one call to the chat model and, when the search runs, one call to the embedding model (more on the first message with a long history).

- **Desktop:** a floating card above the bubble. It doesn't block the page, so you can keep working on the board while it's open. It stays below the view header on short windows.
- **Phones:** a full-screen sheet; the page behind it is inert until you close it.
- **Writing:** `Enter` sends and `Shift+Enter` starts a new line; the box grows to about six lines and counts characters past 3,600 (the limit is 4,000). While a reply streams in, Send turns into **Stop**, which keeps what arrived and marks it "Stopped". You can draft your next message meanwhile.
- **Starting points:** a new chat offers three example questions; clicking one sends it.
- **New chat** (the pen icon) deletes the conversation; `Esc` or the × closes the panel and puts focus back on the bubble. A brass dot on the bubble means a reply finished while the chat was closed.
- **Connection:** the header says Connecting…, Online, Reconnecting… or Offline. A dropped connection comes back on its own (after 1 s, then twice as long each time, up to 30 s; at once when the device comes back online), and a message sent just before the drop is sent again. Offline, the text box is turned off and says "Chat needs a connection".
- **Limits:** one reply at a time, and 20 messages a minute. A message the server turns away stays in the chat, faded, with the reason and **Retry**.
- **When Gemini can't answer:** a reply keeps whatever arrived and says why underneath: "The assistant is busy right now" (over the quota, overloaded or not answering), "Blocked by the AI's safety filters", or "Something went wrong" (anything else, a wrong key included: the server log says which).
- **Accessibility:** finished replies are read out once by screen readers (the streaming text isn't); the typing dots hold still under reduced motion.

How it works:

- **One port:** `npm run dev` and `npm start` run `src/server/index.ts`, which serves the Next.js app and accepts the chat's socket at `/api/chat/socket`. Next keeps its own sockets (dev hot reloading). Changes to the chat's server code need a restart of `npm run dev`.
- **Who's asking:** the socket request carries the session cookie, which the server decrypts with `AUTH_SECRET` (`src/lib/server/chat/socket-auth.ts`). No session gets a 401; a page on another site gets a 403. A socket whose session expires is closed.
- **Events:** both ends check every event against the zod schemas in `src/lib/domain/chat.ts`. The browser sends `send` (with an id it chose, so a resend is never saved twice), `stop` and `clear`; the server sends `hello` (the last 50 messages and any reply under way), `message`, `reply.start` / `reply.delta` / `reply.end`, `cleared`, and `error` (`rate_limited`, `busy`, `invalid` or `server`).
- **Server** (`src/lib/server/chat/`): `socket-server.ts` checks each socket, caps events at about 24 KB and pings every 30 s to drop dead ones; `chat-service.ts` saves messages, runs one turn per person at a time (a reply, or New chat) and sends every change to all of that person's sockets. A responder writes each reply (`responder.ts` defines the seam and the stand-in); a responder throws `ReplyError` to save a reply as `unavailable` or `blocked` rather than `failed`. Messages live in the `chat_messages` collection. A reply cut off by a server restart is saved as failed.
- **Gemini** (`src/lib/server/ai/`): `gemini.ts` calls `models.streamGenerateContent` with plain `fetch` (no SDK), the key in the `x-goog-api-key` header, and reads the reply's server-sent events with `sse.ts`, leaving out the model's thoughts. It retries a 5xx or a dropped connection twice (after 1 s, then 2 s) but not a 429, and gives up if nothing arrives for 60 s. Stop aborts the request. `embeddings.ts` calls `models.batchEmbedContents` (up to 100 texts per request, 768 numbers per vector, 30 s timeout), and `api.ts` holds what both share: the error kinds and the retries. `src/lib/server/chat/gemini-responder.ts` builds each request: `prompt.ts` writes the system instruction, ending with the task digest between `<tasks>` tags, and turns the newest messages, up to 32,000 characters, into Gemini's turns (it leaves out empty and blocked replies, and joins messages by the same side in a row).
- **Tasks** (`src/lib/server/rag/`): `task-context.ts` runs for each reply: it loads your tasks, plans the digest, and searches only for what doesn't fit. `task-digest.ts` groups and words the tasks within the budget (pure, unit-tested). `task-index.ts` keeps `task_embeddings` in step and ranks tasks against the query.
- **Browser** (`src/lib/client/chat/`): `connection.ts` keeps the socket up, `thread.ts` applies server events to the conversation, and `src/lib/stores/chat.ts` ties them to the UI. The socket opens the first time you open the chat, and closes when you sign out.

## Working offline

Pulse keeps your tasks on the device, so the installed app opens and works without a connection.

- **What's kept:** the tasks, settings, sent reminders and session from your last sync, in IndexedDB. Views open with them straight away and refresh as soon as there's a connection.
- **Editing offline:** adding, editing, moving, completing and deleting all work. Each change shows at once and waits in an outbox on the device. It survives reloads and closing the app, and syncs by itself when the connection returns, without a reload.
- **Sync status** sits at the bottom of the sidebar. On phones, an icon appears in the top bar while something is waiting.

  | It says                   | Meaning                                                                                                                                                              |
  | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | All changes synced        | The server has everything                                                                                                                                            |
  | Syncing 2 tasks…          | Edits are on their way                                                                                                                                               |
  | Offline · 2 tasks to sync | No connection; the edits wait on this device                                                                                                                         |
  | Can't reach Pulse · Retry | Online, but the server didn't answer. Pulse retries after 1 s, 2 s, 4 s … (at most 30 s apart), and at once when you click **Retry**, return to the app or reconnect |
  | Signed out                | The session ended; sign in again and the waiting edits sync                                                                                                          |

  Toasts announce going offline, trouble reaching the server, and the recovery ("Synced your edits to 2 tasks.").

- **Conflicts:** the newest edit of a task wins (last-write-wins on the time of the edit). If the same task was changed elsewhere after your offline edit, that version is kept and a toast tells you. Edits to different tasks never conflict.
- **Needs a connection:** changing settings (they're saved to your account), turning notifications on or off, and signing out. Signing out first syncs any waiting edits, then removes your data from the device; if the edits can't be synced, you stay signed in.
- **Another account on the same browser:** the previous account's data and unsynced edits are discarded, never shown or sent as the new user's.
- **Several tabs:** each tab syncs its own edits. Edits left in a tab that was closed while offline sync the next time Pulse opens.

## How data flows

- **Reads:** `GET /api/tasks` returns the signed-in user's tasks. View pages are static shells, so the data always loads in the browser (this is what lets the app shell work offline).
- **Writes:** every change goes into the outbox (`src/lib/client/pending.ts`), then to `POST /api/sync` as full task snapshots, up to 100 per request (`src/lib/client/offline/sync-engine.ts`). The server keeps whichever version has the newer `updatedAt` (last-write-wins), so replaying a write is harmless. Deletes are soft (`deletedAt`), so other devices learn about them.
- **Optimistic UI:** the screen shows server data plus the outbox, so changes appear instantly and fast successive edits never overwrite each other. Several edits to one task while offline are sent as one snapshot.
- **On the device** (`src/lib/client/offline/`): an IndexedDB database named `pulse` holds a snapshot of the session, tasks and settings (`kv`) and one queued snapshot per edited task (`outbox`). A synced edit leaves the outbox only once a snapshot with the server's copy has been saved, so a reload always finds it in one or the other. The snapshot records whose data it is; if a different account signs in, both are cleared. Restored data is shown at once and refetched whenever there's a connection.
- **Service worker:** it precaches the app shell but never caches `/api` responses: a second copy there would survive sign-out and could be older than the app's own. It shows a notification for every push (Safari withdraws permission from sites that don't) and tells open windows, which show a toast. Clicking one focuses an open Pulse window and opens the task there, or opens `/board?task=<id>`; that link and the `?new=1` shortcut work offline too.
- **Ordering:** each task has a fractional order key (`src/lib/domain/ordering.ts`). A drop writes one new key between its neighbours, so moving a card never renumbers a column.
- **Repeating tasks:** the next occurrence of a series gets the id `<series id>:<yyyy-MM-dd>` (the series id is the first task's id). Two devices that complete the same occurrence therefore write the same task, settled by last-write-wins, instead of creating two. Upcoming occurrences are worked out on the device and never stored (`src/lib/domain/series.ts`).
- **Settings:** `GET` / `PUT /api/settings` read and replace the user's preferences, stored on their user document. A setting the user never saved reads as its default. Saving changed reminder settings reschedules the user's open tasks.
- **Reminders** (`src/lib/server/reminders.ts`, `dispatch.ts`): a task's reminder rules live on the task (`reminders`; `null` means "use the defaults"). After every write that can move them, `putTask` turns them into one `reminders` document per moment a rule fires, adding new future ones and removing ones no longer wanted. Ones already sent stay as history. The worker's `dispatchDueReminders` claims each due reminder with an atomic `findOneAndUpdate` (`pending → sending`, with a 2-minute lease), so it is sent once even with several workers. It checks the task still wants it, records it in `notifications` (what the bell lists, via `GET /api/notifications`), pushes it to every subscribed device (`push_subscriptions`, kept by `POST`/`DELETE /api/push/subscriptions`) and marks it sent. Devices whose subscription has gone (404/410) are forgotten. A temporary push failure is retried on the next run, five tries in all. If a worker dies between sending and recording, the reminder is sent again with the same push topic and notification tag, so the device shows it once.
- **Overdue sweep:** every minute the worker logs one `overdue` activity event per due date an open task misses (for the Phase 2 nudges).
- **Chat:** over its own WebSocket rather than `/api`, and saved only on the server (`chat_messages`); nothing of it is kept on the device for offline use. With a key set, each message, the recent conversation and a digest of your tasks go to Google Gemini to write the reply, and task text goes to its embedding model for the search (vectors kept in `task_embeddings`). See [Assistant chat](#assistant-chat).
- **One write path on the server:** `putTask` in `src/lib/server/task-service.ts` enforces ownership and last-write-wins, schedules reminders, and logs activity events (`activity_events`: created, moved, completed, reopened, rescheduled, updated, deleted, and the worker's overdue) for the Phase 2 nudges.

## Design tokens

The whole palette ("Atelier") lives in one place: the `@theme` block in [`src/app/globals.css`](src/app/globals.css). Warm ivory paper with white cards, navy navigation chrome (sidebar and mobile bars, with a brass marker on the current view), and terracotta for the brand and primary actions (`bg-cta`). Each board column has its own hue and tint: slate for Backlog, blue for To Do, ochre for In Progress, green for Done. Amber marks due soon and high priority; rose marks overdue and urgent. Labels pick one of six muted hues from their name. Headings, column titles, the logo and calendar dates use Fraunces (variable, with its "soft" axis turned halfway up); everything else uses Inter, task titles included (dense user text reads best in a sans). `tests/unit/tokens.test.ts` fails if a change breaks WCAG AA contrast (text on paper, tints, navy and coloured badges, plus a visible focus ring) or drifts from the values the manifest and icons use (`src/lib/theme.ts`).

Motion: springs share a few presets in [`src/lib/motion.ts`](src/lib/motion.ts) (snappy indicators, button presses, popping counts, dialogs, the drawer), so every interaction moves alike. The system's reduced-motion setting is respected: CSS animations collapse to their end state, Motion skips transform animations, and the confetti is left out altogether.

## Install on macOS

Use a production build (`npm run build && npm start`) or a deployed HTTPS URL. `localhost` counts as secure, so installing locally works.

### Chrome (or Edge)

1. Open the app in Chrome.
2. Click the **install icon** at the right end of the address bar, or open the **⋮** menu → **Cast, save and share** → **Install page as app…**
   (Edge: **⋯** → **Apps** → **Install this site as an app**.)
3. Pulse opens in its own window and is added to Launchpad and `~/Applications/Chrome Apps`. To keep it in the Dock, right-click its Dock icon → **Options** → **Keep in Dock**.
4. Right-click the Dock icon for the **New task** and **This week** shortcuts.

### Safari (macOS Sonoma 14 or later)

1. Open the app in Safari.
2. Choose **File** → **Add to Dock…** (or the **Share** button → **Add to Dock…**), then confirm the name.
3. Pulse appears in the Dock and in `~/Applications`, and opens in its own window.

Notes for Safari:

- A Safari web app keeps its own cookies and storage, separate from Safari. You sign in again inside the app.
- Safari does not support manifest shortcuts, so the Dock menu has no **New task** or **This week** items.

### Check installability

In Chrome DevTools → **Application** → **Manifest**, the **Installability** section should list no errors. (Lighthouse no longer has a PWA category; this panel is the source of truth.)

### Lighthouse

The views need a signed-in session, so audit a production build in a signed-in Chrome: DevTools → **Lighthouse** → Performance, Accessibility, Best practices and SEO. Use an incognito window (extensions skew the numbers), sign in there first, and take the median of a few runs.

Results on 28 November 2026 (Lighthouse 13.6, median of three runs each):

| View  | Desktop | Mobile | Accessibility | Best practices | SEO |
| ----- | ------- | ------ | ------------- | -------------- | --- |
| Board | 100     | 99     | 100           | 100            | 100 |
| Week  | 100     | 98–99  | 100           | 100            | 100 |
| Month | 100     | 98     | 100           | 100            | 100 |

What kept it there:

- **Entrances start at 1% opacity, not 0.** Chrome doesn't count an invisible element as painted until a fade on it ends, so a fade from 0 pushed every page's Largest Contentful Paint back by the whole entrance (mobile LCP 5.1 s → 0.9 s).
- **Week and Month wait for the week's first day** before laying out the days, and their loading placeholders don't depend on it. Before, an account whose weeks start on Sunday saw the grid redrawn a column over once settings arrived (Month CLS 0.38 → 0.001). Week also holds the **Unscheduled** tray's place while it loads.
- **The Markdown renderer loads on demand**, the first time a description is shown; it was the biggest library on every page. The service worker still precaches it, so descriptions render offline.

### Reset the app during development

DevTools → **Application** → **Storage** → **Clear site data** removes the service worker, its caches and the offline data in IndexedDB (including edits that haven't synced). To look at the offline data instead, open **Application** → **IndexedDB** → **pulse**. To uninstall, open the installed app's **⋮** menu → **Uninstall Pulse** (Chrome) or drag it from `~/Applications` to the Trash (Safari).
