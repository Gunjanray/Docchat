# Docchat

Docchat answers questions about a public GitHub repository using its root README and Markdown files under `docs/`. It indexes text by section in PostgreSQL with pgvector. FastAPI retrieves the five closest passages and sends them to the configured language model. Answers link to line ranges at the indexed commit. Each question is searched independently, and the interface displays saved questions and answers per repository.

## Run locally

You’ll need Python 3.11+, Node.js 20.19+ or 22.12+, a PostgreSQL-compatible database with pgvector, and a Sarvam API key. Docchat uses `sarvam-105b` for answers and `embeddinggemma-2` for search. Both use Sarvam API credits. [Sarvam API pricing](https://docs.sarvam.ai/api/getting-started/pricing)

From the workspace root in PowerShell, create `.env` if needed. Set `AI_PROVIDER=sarvam` and add your key as `SARVAM_API_KEY`. You can also set `GITHUB_TOKEN` to raise GitHub’s API rate limit. Keep both values in the backend environment.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

With an existing PostgreSQL instance, set `DATABASE_URL` in `.env` and enable pgvector in that database. With Docker Compose, you can start the bundled database with `docker compose up -d --wait db`.

Start FastAPI from the workspace root.

```powershell
python -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
& .\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Run the frontend from another PowerShell window.

```powershell
Set-Location frontend
npm.cmd install
npm.cmd run dev
```

Open [Docchat](http://127.0.0.1:5173). For a first query, import `https://github.com/fastapi/fastapi` and ask “How do I install FastAPI?” Follow a citation to check the source. To serve the built frontend from FastAPI instead, run `npm.cmd run build` in `frontend` and restart the backend.

Re-import a URL to update its indexed commit. The importer reads up to 50 eligible files, skips files above 120 KB, and stores up to 450 chunks per repository. This local workspace shares imported repositories and saved exchanges among anyone with access to the running app.

To use an existing OpenAI setup, set `AI_PROVIDER=openai` and `OPENAI_API_KEY`. After changing providers, restart FastAPI and re-import repositories to regenerate their embeddings. Saved exchanges remain available.

## Check retrieval and answers

For one indexed commit, write 15 questions with known answers and 5 questions whose answers are absent from the docs. For each known answer, record its expected source file and section, then check the top five retrieved passages and the citations returned in the answer. For the other questions, count how often the app says it found insufficient evidence. Run the same questions against the same commit when comparing changes to chunk size, retrieval, or the answer model.
