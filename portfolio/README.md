# Thinknote — AI-Powered Offline-First Notes & Task Manager

> **Closed-Source Notice:** Thinknote is a proprietary, closed-source application. This repository/folder serves as a technical portfolio showcase presenting the architecture, engineering highlights, tech stack, and [selected standalone code excerpts](./examples/) demonstrating key subsystems.

---

## Overview

**Thinknote** is a cross-platform (Android, iOS, and Web) offline-first note-taking and task management application built with **React Native (Expo)**. It combines structured project/section/task hierarchies and a Notion-style block editor with an **agentic, multi-provider AI assistant** and **real-time voice transcription**.

Unlike cloud-dependent note apps that break without connectivity, Thinknote treats local **SQLite** as the source of truth—giving instant reads/writes—and synchronizes changes to **Supabase** in the background with timestamp-based conflict resolution. Users can bring their own API keys for **Anthropic Claude, OpenAI, Google Gemini, OpenRouter, Groq, or any OpenAI-compatible local/remote server** (e.g., Ollama, DeepSeek, LM Studio), and let the AI assistant directly read, organize, tag, and update their workspace via structured tool calling.

### Key Capabilities
- **Hierarchical Workspace:** Projects → Sections → Recursive Subtasks, Tags, Custom Filters, and Reusable Snippets.
- **Custom Rich-Text & Block Editor:** Built on TipTap/ProseMirror with headings, checklists, bullet lists, and recursive collapsible toggle blocks—compiled into a 100% offline WebView bundle on mobile and mounted natively on web.
- **Multi-Provider AI Agent:** Unified conversation and tool-calling loop across 6+ LLM providers with 20+ workspace tools (create/update/complete tasks, query by project/section/tag, manage tags & sections), configurable system prompts, and request inspection.
- **Real-Time Voice Input & TTS:** Live speech-to-text streaming over WebSockets using Deepgram Flux (with turn-detection events) and text-to-speech playback.
- **Offline-First Sync Engine:** Local SQLite persistence with dirty-checked periodic auto-sync, foreign-key-ordered push/pull pipelines, and latest-wins conflict resolution.
- **Mobile Productivity UX:** Draggable sidebar, floating quick-note bubble, haptic feedback, dark/light theme synchronization, and EAS OTA updates.

---

## Architecture at a Glance

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    Expo Router UI (Android / iOS / Web)                 │
│  Projects · Tasks · Filters · Snippets · Floating Bubble · AI Chat UI   │
└───────────┬──────────────────────┬──────────────────────┬───────────────┘
            │                      │                      │
            ▼                      ▼                      ▼
┌───────────────────────┐ ┌────────────────────┐ ┌────────────────────────┐
│   Offline-First Data  │ │  Rich Note Editor  │ │    AI & Voice Layer    │
│  • Expo SQLite (CRUD) │ │  • TipTap / PM     │ │  • Multi-Provider API  │
│  • TanStack Query     │ │  • Custom Toggle   │ │    (Claude/OpenAI/     │
│  • AutoSync Hook      │ │    & Task Nodes    │ │     Gemini/Groq/etc.)  │
│  • Supabase Push/Pull │ │  • esbuild Offline │ │  • 20+ Tool Registry   │
│    (FK-ordered sync)  │ │    WebView Bundle  │ │  • Deepgram Flux WS    │
└───────────────────────┘ └────────────────────┘ └────────────────────────┘
```

---

## Technical Highlights

### 1. Multi-Provider AI Tool-Calling Engine
Each LLM vendor expects a different schema format for function/tool calling: Anthropic uses `input_schema`, OpenAI-compatible APIs wrap schemas under `{ type: 'function', function: { parameters } }`, and Google Gemini requires an uppercase OpenAPI schema subset inside `functionDeclarations`. I built a single **Tool Registry** that validates and stores each tool once, dynamically translates schemas for all three wire protocols, and executes multi-turn tool loops (up to 5 iterations) with live UI status updates.
- 📄 See [`examples/01-multi-provider-tool-registry.js`](./examples/01-multi-provider-tool-registry.js)

### 2. Custom ProseMirror / TipTap Collapsible Toggle Node
To achieve a Notion-like collapsible toggle experience (`toggleBlock → toggleSummary + toggleContent`) with recursive nesting, I engineered a custom ProseMirror schema and keyboard transaction handler. Pressing `Enter` inside a non-empty summary splits trailing text into a new sibling toggle; pressing `Enter` on an empty summary or trailing empty paragraph cleanly unwraps/exits the toggle using atomic ProseMirror transactions (`tr.replaceWith`, `tr.mapping.map`, `TextSelection`).
- 📄 See [`examples/02-tiptap-toggle-extension.js`](./examples/02-tiptap-toggle-extension.js)

### 3. Zero-CDN Offline Rich-Text Editor Pipeline
WebView-based mobile editors often rely on external CDNs, which fail offline and introduce cold-start latency. I created a custom `esbuild` pipeline that compiles TipTap, ProseMirror, custom extensions, and minified CSS into a single self-contained IIFE HTML module (`editorHtml.generated.js`). The build script escapes inline `</script` sequences, injects theme-aware CSS resets, and fails the build if any external CDN reference is detected.
- 📄 See [`examples/03-offline-editor-bundler.mjs`](./examples/03-offline-editor-bundler.mjs)

### 4. Lossless Bidirectional ProseMirror ↔ Plain-Text Serializer
To keep SQLite storage compact, human-readable, searchable, and directly consumable by AI prompts, I wrote a recursive round-trip serializer between TipTap JSON ASTs and a Markdown-like indented plain-text format (supporting headings, nested bullet/task lists, recursive `>` toggle blocks, and multi-line hard breaks), backed by automated round-trip tests.
- 📄 See [`examples/04-bidirectional-markdown-serializer.js`](./examples/04-bidirectional-markdown-serializer.js)

### 5. Offline-First Dirty-Checked Auto-Sync & Conflict Resolution
Rather than polling or syncing blindly, the app tracks `sync_status` and `updated_at` locally in SQLite. A custom TypeScript `useAutoSync` hook runs a 4-minute dirty check that skips network calls when no local records are pending, pauses automatically when `AppState` transitions to the background to save battery, syncs tables in strict foreign-key dependency order (`projects → sections → tags → tasks`), resolves conflicts with a latest-wins timestamp strategy, and invalidates TanStack Query caches upon completion.
- 📄 See [`examples/05-offline-first-autosync-hook.ts`](./examples/05-offline-first-autosync-hook.ts)

### 6. Real-Time Speech-to-Text Streaming on React Native
React Native's built-in `WebSocket` implementation does not support custom HTTP headers for authentication. To stream 16kHz PCM (`linear16`) microphone audio to Deepgram's Flux v2 endpoint, I implemented a custom WebSocket client authenticating via `Sec-WebSocket-Protocol` (`['token', apiKey]`), complete with connection timeouts, structured turn-detection events (`endOfTurn`, `eagerEndOfTurn`), and normalized error handling.
- 📄 See [`examples/06-deepgram-websocket-client.js`](./examples/06-deepgram-websocket-client.js)

---

## Technologies & Stack

| Layer | Technologies |
| :--- | :--- |
| **Framework & Navigation** | React Native `0.81`, React `19`, Expo SDK `54` (New Architecture + React Compiler), Expo Router `6` |
| **Language & Tooling** | TypeScript, JavaScript (ES2020+), `esbuild`, ESLint |
| **State & Data Layer** | Expo SQLite (local-first DB), TanStack React Query `5`, Supabase (`@supabase/supabase-js`), AsyncStorage |
| **Rich-Text Editor** | TipTap `2`, ProseMirror (`@tiptap/pm`), `react-native-webview` (mobile), native DOM mount (web) |
| **AI & Voice** | Anthropic Claude API, OpenAI API, Google Gemini API, OpenRouter, Groq, OpenAI-compatible endpoints, Deepgram Flux (STT WebSocket) & Deepgram TTS, `expo-av`, `react-native-live-audio-stream` |
| **UI & Animations** | React Native Reanimated `4`, Gesture Handler, Draggable FlatList, Safe Area Context, Expo Haptics |
| **Build & Delivery** | Expo Application Services (EAS Build & EAS Update / OTA) |

---

## What I Learned

1. **Designing True Offline-First Sync Is Mostly About Ordering & Edge Cases:**
   Handling deletes before updates, respecting foreign-key dependency graphs (`projects → sections → tags → tasks`), and resolving timestamp conflicts cleanly taught me why local-first architecture must be designed from the schema up—not bolted on later.
2. **ProseMirror Transactions & Selection Mapping:**
   Building custom recursive block nodes (`ToggleExtension`) required understanding ProseMirror's immutable document tree, `Node` schemas, `tr.mapping.map` position translation across edits, and how Android/iOS soft keyboards interact with `contenteditable` inside a WebView.
3. **Bridging Native & WebView Without Jank:**
   Eliminating CDN dependencies via an `esbuild` single-file bundle, using a `READY` handshake protocol over `injectJavaScript` / `postMessage`, and updating themes via runtime messages instead of reloading the WebView made the embedded editor feel indistinguishable from a native control.
4. **Abstracting Across Divergent LLM APIs:**
   Supporting Claude, OpenAI, Gemini, and OpenAI-compatible local models under one roof exposed subtle protocol differences—from Gemini's strict OpenAPI schema subset and `thoughtSignature` preservation to normalizing alternating user/assistant message histories before sending requests.
5. **Platform Constraints in Real-Time Audio on Mobile:**
   Streaming live audio on Android/iOS surfaced real-world mobile constraints: authenticating WebSockets without custom headers (`Sec-WebSocket-Protocol`), managing microphone permissions, and gracefully handling background/foreground lifecycle transitions.

---

## Selected Code Examples

The [`examples/`](./examples/) directory contains sanitized, standalone excerpts from key parts of the codebase:

| File | What It Demonstrates |
| :--- | :--- |
| [`01-multi-provider-tool-registry.js`](./examples/01-multi-provider-tool-registry.js) | Single-source AI tool registry with schema adapters for Anthropic Claude, OpenAI, and Google Gemini |
| [`02-tiptap-toggle-extension.js`](./examples/02-tiptap-toggle-extension.js) | Custom recursive TipTap/ProseMirror collapsible toggle node with transaction-based keyboard handling |
| [`03-offline-editor-bundler.mjs`](./examples/03-offline-editor-bundler.mjs) | `esbuild` pipeline compiling a self-contained offline WebView editor bundle with zero-CDN verification |
| [`04-bidirectional-markdown-serializer.js`](./examples/04-bidirectional-markdown-serializer.js) | Recursive ProseMirror JSON → indented plain-text serializer for compact offline storage & AI context |
| [`05-offline-first-autosync-hook.ts`](./examples/05-offline-first-autosync-hook.ts) | Battery-aware, `AppState`-managed React Native auto-sync hook with dirty checking & React Query invalidation |
| [`06-deepgram-websocket-client.js`](./examples/06-deepgram-websocket-client.js) | React Native WebSocket client for Deepgram Flux real-time STT using `Sec-WebSocket-Protocol` auth |
