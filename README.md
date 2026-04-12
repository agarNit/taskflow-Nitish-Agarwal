# TaskFlow: Take-Home Assignment

- **Name:** Nitish Agarwal
- **Role:** Backend Engineer (1–3 YOE)
- **Language choice:** TypeScript (Node.js) - Chosen because it's the language I have worked with the most.

---

## Overview

TaskFlow is a task management REST API. Users register and log in, create projects, and manage tasks inside those projects. Tasks can be assigned to other users, filtered by status or assignee, and tracked through a simple todo → in_progress → done workflow.

**What it does:**
- User registration and login with JWT-based authentication
- Create and manage projects (owner controls access)
- Create tasks inside projects, assign them to users, update status and priority
- List projects you own or are assigned to
- Filter tasks by status or assignee with pagination
- Project stats: task counts by status and by assignee

**Tech stack:**

```
## Tech Stack

| Layer            | Choice                                           |
|------------------|--------------------------------------------------|
| Runtime          | Node.js 20 LTS                                   |
| Language         | TypeScript 5 (strict mode)                       |
| Framework        | Fastify 4                                        |
| Database         | PostgreSQL 16                                    |
| DB Driver        | pg (node-postgres) — raw parameterized SQL       |
| Migrations       | node-pg-migrate                                  |
| Validation       | Zod                                              |
| Auth             | JWT (`@fastify/jwt`) + bcrypt (cost 12)          |
| Testing          | Vitest + Fastify `.inject()`                     |
| Containerization | Docker + Docker Compose                          |
```

---

## Architecture Decisions

### How it's structured

The codebase uses a two-layer architecture: **Routes → Services**.

- **Routes** (`src/routes/`) handle only HTTP concerns — parse the request, validate the body with Zod, call the service, send the response. No business logic lives here.
- **Services** (`src/services/`) hold all business logic and SQL queries. They don't know about `request` or `reply`.

### Why structured this way?
 Routes handle HTTP, services handle logic and SQL. It's the minimum separation that keeps concerns clean without adding any complexity which I don't need yet.

### Tradeoffs made

- **Raw SQL over ORM**  
  - **What I chose:** Full visibility into every query, easy to debug and optimize  
  - **What I gave up:** Less convenient for complex relations at scale  

- **JWT, no refresh tokens**  
  - **What I chose:** Stateless, zero infrastructure  
  - **What I gave up:** Can't invalidate a token before it expires (24h window)    

- **No concurrency handling (optimistic/pessimistic locking not implemented)**  
  - **What I chose:** Simpler implementation, faster development  
  - **What I gave up:** Risk of race conditions (e.g., two users modifying the same task simultaneously may overwrite changes)

### What was intentionally left out

- **Rate limiting**  
  - **Decision:** `@fastify/rate-limit` is a one-line add.
  - **Reason:** Left out to keep scope minimal. Can be added before going to production.

- **Refresh tokens**  
  - **Decision:** Not implemented.  
  - **Reason:** 24-hour TTL seems okay for dev.  

- **Redis / caching**  
  - **Decision:** Not used  
  - **Reason:** No read-heavy patterns that justify a cache. Would add after careful consideration.

- **Soft deletes**  
  - **Decision:** Not implemented  
  - **Reason:** Adds query complexity (`WHERE deleted_at IS NULL` everywhere). Hard deletes are simpler and sufficient 

- **Observability (metrics, tracing)**  
  - **Decision:** Minimal setup  
  - **Reason:** Used Pino for logging (Not the part of core logic to spend time on)


### What I'd add with more time

- Rate limiting on relevant APIs.                                                                                                               
- Replace direct SQL queries with ORM based setup.                                                                                              
- Refresh tokens + shorter JWT TTL instead of a single token with 24 hour expiry.                                                               
- Email notification on task assignment or task update. 

---
## Running Locally

```bash
git clone https://github.com/agarNit/taskflow-Nitish-Agarwal.git
cd taskflow-Nitish-Agarwal
cp .env.example .env
docker compose up --build
# API available at http://localhost:8080

#Test Credentials:
Email: test@example.com
Password: password123
```
---

## Running Migrations
The API migrates the database and seeds sample data automatically on start.

- API: http://localhost:8080
- Healthcheck: `GET /health`
- Readiness (DB ping): `GET /ready`

---

## Running Tests

Tests require a running Postgres. Start it once, then run tests as many times as you like:

```bash
# Start just the database
docker compose up postgres -d

# From the backend directory
cd backend
pnpm install
pnpm test
```

---

## Project Structure

```
.
├── backend/
│   ├── src/
│   │   ├── config.ts          # Zod-parsed env vars — fails fast if misconfigured
│   │   ├── db.ts              # pg.Pool singleton + query() helper
│   │   ├── errors.ts          # AppError class hierarchy
│   │   ├── app.ts             # Fastify instance, plugins, routes, error handler
│   │   ├── main.ts            # entry point — migrate, seed, listen, graceful shutdown
│   │   ├── migrator.ts        # runs node-pg-migrate programmatically at boot
│   │   ├── seed.ts            # idempotent seed data (gated by SEED_ON_BOOT env)
│   │   ├── middleware/
│   │   │   └── auth.ts        # requireAuth preHandler (JWT verify)
│   │   ├── routes/
│   │   │   ├── auth.ts        # POST /auth/register, POST /auth/login
│   │   │   ├── projects.ts    # CRUD + stats
│   │   │   └── tasks.ts       # CRUD with filters
│   │   └── services/
│   │       ├── auth.ts        # register/login business logic
│   │       ├── projects.ts    # project logic + assertAccess
│   │       └── tasks.ts       # task logic + delete permission
│   ├── migrations/
│   │   └── 1712700000000_init.sql
│   └── tests/
│       ├── helpers.ts
│       ├── auth.test.ts
│       ├── projects.test.ts
│       └── tasks.test.ts
├── api/bruno/                 # Bruno API collection (import in Bruno app)
├── docker-compose.yml
└── .env.example
```

---

## API Reference

- Install and open Bruno App.
- Click on "Open Collection" -> Select the /api/bruno folder.
- In Bruno, select Local environment from top right corner if not already selected.
- Test the apis present.

#### **Bruno collection**: [api/bruno/](https://github.com/agarNit/taskflow-Nitish-Agarwal/tree/main/api/bruno) 



### Endpoints:

#### 1. Auth (no token required)

| Method | Path | Body | Response |
|---|---|---|---|
| POST | /auth/register | `{ email, password, name }` | 201 `{ token, user }` |
| POST | /auth/login | `{ email, password }` | 200 `{ token, user }` |

#### 2. Projects (Bearer token required)

| Method | Path | Notes |
|---|---|---|
| GET | /projects | Paginated (`?page=&limit=`). Own projects + projects with assigned tasks. |
| POST | /projects | Creates project, caller becomes owner. |
| GET | /projects/:id | Project + embedded tasks array. |
| PATCH | /projects/:id | Owner only. |
| DELETE | /projects/:id | Owner only. Cascades all tasks. |
| GET | /projects/:id/stats | `{ byStatus: { todo, in_progress, done, total }, byAssignee: [...] }` |

#### 3. Tasks (Bearer token required)

| Method | Path | Notes |
|---|---|---|
| GET | /projects/:id/tasks | Paginated. Filters: `?status=&assignee=`. |
| POST | /projects/:id/tasks | Any project member. `created_by_id` set to caller. |
| PATCH | /tasks/:id | Any project member. |
| DELETE | /tasks/:id | Project owner OR task creator. |

#### 4. Error shape (all errors)
```json
{ "error": "description", "fields": { "email": "invalid email" } }
```
`fields` only present on `400` validation errors.

| Code | Meaning |
|---|---|
| 400 | Validation failed |
| 401 | Missing or invalid JWT |
| 403 | Authenticated but not authorized |
| 404 | Resource not found |
| 409 | Conflict (e.g. email already registered) |
| 500 | Internal server error |

--- 
## What I'Do With More Time
```
- Add throttling in core APIs like Task Creation.
- Concurrency control using locking during task update by two users simultaneously.
- Shareable task/project links sent over email to the assignees accessed using passcode or something different.
- Replace a manual postgres container initialisation for testing with automated postgres setup with a single test command.
```