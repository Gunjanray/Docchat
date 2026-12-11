# Docchat

Ask questions about a public GitHub repository and get answers that link to the exact lines in its documentation.

`FastAPI` · `React` · `TypeScript` · `PostgreSQL` · `pgvector` · `Sarvam AI`

---

### `$ whoami`

```text
input       Public GitHub repository URL
index       Root README and Markdown under docs/
retrieve    Five passages ranked by vector similarity
answer      Streamed response with links to the indexed GitHub commit
```

### What you can do

- Import a repository, ask how to install or configure it, and open a citation to check the answer.
- Switch between indexed repositories and return to saved conversations.
- Re-import a repository to index its latest documentation. Existing citations still point to the commits they came from.

### Toolbox

| Layer | Stack |
| --- | --- |
| Interface | React, TypeScript, Vite |
| API | Python, FastAPI |
| Storage and retrieval | PostgreSQL, pgvector |
| Chat and embeddings | `sarvam-105b`, `embeddinggemma-2` |

### Run locally

Start PostgreSQL with pgvector, add `SARVAM_API_KEY` to your local `.env`, and start the API and frontend. [Local setup guide](DOCCHAT.md)

Try `https://github.com/fastapi/fastapi` and ask **How do I install FastAPI?**
