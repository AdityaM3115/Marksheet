# Marksheet: auto assignment grader (with OCR)

FastAPI backend + dashboard frontend (served by FastAPI, no build step) + Ollama qwen2.5:3b.

## Run
    ollama pull qwen2.5:3b
    pip install -r requirements.txt
    cd backend
    ADMIN_KEY=yourkey uvicorn main:app --reload      # default key: admin123
Open http://localhost:8000. Enter the admin key in the sidebar to unlock Dashboard, Reference and Submissions.

## Structure
    backend/main.py      routes + admin key check
    backend/grader.py    keywords + LLM meaning/framing, weights 0.3/0.5/0.2
    backend/extract.py   PDF / DOCX / TXT text extraction
    backend/db.py        SQLite (refs, subs)
    frontend/index.html  dashboard UI, highlights, browser text-to-speech
