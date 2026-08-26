# Skills Rocket 🚀

**Skills Rocket** is an AI-powered certification training platform for cloud and IT certifications (Microsoft, AWS, Google Cloud). It combines an adaptive practice/exam engine, a RAG-grounded AI learning coach, a goal-driven progress tracker, hands-on coding/lab simulations, and a manager-facing content pipeline — all in one product.

## Project description

Skills Rocket started from a simple frustration: most certification prep tools are either static question dumps or generic chatbots with no idea what's actually in your course material. We wanted something that felt like a real coach — one that knows exactly which content you've studied, tracks where you're weak, and keeps generating fresh, relevant practice instead of recycling the same 50 questions forever.

The story of the build follows the product's own epics. We started with the foundation: a certifications catalog, a question bank, and a "Smart Certification Lab" with two modes — timed Practice sessions with adaptive difficulty, and full Certification Mode mock exams. Once that skeleton worked end to end (seed data, scoring, session summaries), we layered in the AI Learning Coach: a RAG-based chat tutor that answers questions using the actual ingested course content, generates weakness reports after every exam session, and produces personalized study plans instead of one-size-fits-all advice.

From there we built the Learning Journey Hub, turning raw scores into a readiness score per certification, a milestone-based roadmap, practice history analytics, and a manager dashboard so team leads can see who's exam-ready. Then came the Live Practice Workspace: an in-browser coding IDE with auto-graded test cases for language/cloud challenges, plus a drag-and-drop Lab Simulation canvas where learners architect AWS/Azure/GCP infrastructure and get validated against scenario rules.

The last major piece was content ingestion. Everything above is only as good as the material behind it, so we gave managers a content-sources area to upload PDFs/text or paste document links, tagged to a certification or topic. Behind the scenes each source goes through extraction → chunking → embedding into the same content-chunks table the AI coach and question generator already use, with per-source status (processing/ready/failed) so managers can see the pipeline work.

What we learned: grounding an AI coach in real content is only as safe as the plumbing around it. Letting managers fetch arbitrary URLs and upload arbitrary files opened real security questions — SSRF (a "fetch this link" feature can be tricked into hitting internal services or cloud metadata endpoints unless every resolved IP, including IPv6 transition addresses like 6to4/Teredo/NAT64 that can smuggle in a private IPv4 address, is checked), and access control (an object storage path is just a string, so upload flows need a server-side ledger proving who actually requested that path, not just an ACL set after the fact). Getting the ingestion pipeline to correctly extract text from both uploaded and linked PDFs — not just plain text — while keeping the server bundle able to find pdf.js's worker script at runtime was its own multi-step debugging exercise.

The biggest overall challenge was keeping the learner-facing experience completely unaffected while all of this infrastructure work happened underneath: exam sessions, scoring, and the coach all read from the same DB-first content layer regardless of whether a chunk came from seeded data, a manager upload, or a fetched link.

## AI-Synthesized Practice Questions

A fixed set of seed questions gets memorized fast, and official test-prep material for these certifications is limited and often reused verbatim across prep tools — learners quickly run out of genuinely new practice. Skills Rocket solves this by treating the question bank as something that grows over time instead of a one-time data dump.

Each certification starts with a base layer of seed questions plus real training content sourced from the certification's official provider (AWS Skill Builder, Microsoft Learn, or Google Cloud Skills Boost). That seed content is chunked and embedded into the same vector store the AI Learning Coach uses for RAG. On top of that, a content agent periodically checks every certification's question bank, broken down by topic and difficulty, and tops up any bucket that's too thin: it retrieves the most relevant grounded context for that topic via RAG, then prompts an AI model to author a new exam-grade multiple-choice or multiple-response question anchored in that context, complete with an explanation. The result is persisted alongside the original seed questions, tagged internally as `source: "ai"` (versus `source: "seed"` for the original hand-authored set), so practice and exam sessions draw from a fixed foundation plus a continuously enriched, AI-authored layer rather than either one alone.

This top-up runs two ways: automatically on a recurring scheduled sweep across all certifications, and on demand when a manager clicks "Refresh content" for a specific certification from the manager dashboard. Either way, generation always happens ahead of time in the background — learner-facing practice and exam sessions only ever read questions that have already been written to the database, never generating a question live during a session.

## Built with

TypeScript, Node.js, React, Vite, Express, PostgreSQL, Drizzle ORM, pgvector, Zod, Orval (OpenAPI codegen), Clerk (authentication), OpenAI API (question generation, embeddings, RAG chat), Replit Object Storage, Monaco Editor, React Flow, pnpm workspaces, esbuild

## How to use Skills Rocket

### For learners

1. **Sign up / sign in** via the Clerk-powered auth flow on the landing page.
2. **Browse certifications** in the catalog (Microsoft, AWS, Google Cloud) and open one to see its description, topics, difficulty, and question count.
3. **Practice mode** — pick a topic and difficulty (Easy/Medium/Hard); answer questions one at a time and get instant scoring plus an AI-generated explanation for each answer.
4. **Certification mode** — take a timed mock exam that simulates the real test (randomized questions, exam-length timer); submit to see your final score and time taken.
5. **Ask the AI Coach** — open the chat coach from any certification or question to ask follow-up questions; answers are grounded in the actual ingested course content (RAG), not just generic knowledge.
6. **Check your dashboard** — after each session, review your auto-generated weakness report, personalized study plan, and readiness score (0–100%) per certification, plus a milestone roadmap of what to study next.
7. **Track progress over time** — view your practice history, score trends, accuracy-by-topic breakdown, and weekly AI-generated improvement insights.
8. **Try the Live Practice Workspace**:
   - **Live Coding**: pick a coding challenge, write code in the in-browser editor, run it against test cases, and get pass/fail feedback with hints after repeated attempts.
   - **Lab Simulation**: drag and drop cloud components (VPC, EC2, S3, Load Balancer, etc.) onto the canvas, wire them together, and validate your architecture against the lab scenario's requirements.

### For managers / team leads

1. **Open the manager dashboard** to see your team's readiness scores per certification, who's exam-ready, and an exportable report.
2. **Go to Content Sources** to feed the study library with real material:
   - **Upload a document** (PDF or plain text) and tag it to a certification/topic.
   - **Paste a document link** instead of uploading a file — the system fetches and extracts its text the same way.
3. **Watch the per-source status** move from *processing* → *ready* (or *failed*, with an error you can act on). Once ready, the content is automatically chunked and embedded into the same store the AI coach and question generator draw from — no separate publishing step needed.
4. Uploaded and linked content only affects what the AI can search and reference; it never changes or overwrites the core learner experience.

### Running the project locally (for developers)

```bash
# install dependencies
pnpm install

# push the database schema (first run / after schema changes)
pnpm --filter @workspace/db run push

# run the API server
pnpm --filter @workspace/api-server run dev

# run the web app
pnpm --filter @workspace/skill-rocket run dev

# full monorepo typecheck
pnpm run typecheck
```

Required environment variables include a Postgres `DATABASE_URL`, Clerk keys (`CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`), an `OPENAI_API_KEY`, and object storage configuration (`DEFAULT_OBJECT_STORAGE_BUCKET_ID`, `PRIVATE_OBJECT_DIR`, `PUBLIC_OBJECT_SEARCH_PATHS`) — all of which are already provisioned as secrets in this Replit project.
