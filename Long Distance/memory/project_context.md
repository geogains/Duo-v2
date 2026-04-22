---
name: Project context — Duo long-distance games platform
description: Overview of what has been built and why, to orient future sessions
type: project
---

Building "Duo" — a 2-player multiplayer mini-game platform for long-distance couples/friends.

**Why:** First game in a planned series of social mini-games for couples in different countries. Both emotional/fun experience and technical foundation matter.

**Tech stack:** Plain HTML/CSS/JS (no framework), Supabase (Postgres + Realtime), deployed on Vercel.

**Database:** Two tables — `rooms` (status, game_type, game_state JSONB) and `players` (name, is_host, is_ready, last_seen). Game state lives entirely in `rooms.game_state` JSONB so new games need no schema changes.

**Current state (as of 2026-04-22):** Full MVP implemented. Room create/join, lobby with ready system, Noughts & Crosses with rematch flow. Requires Supabase credentials in `js/config.js` and schema run from `schema.sql`.

**How to apply:** When adding features, respect the game module interface (export `create`, `buildInitialState`) and the GAMES registry in `js/games/registry.js`.
