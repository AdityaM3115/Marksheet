import json, os, time, statistics
from collections import Counter
from fastapi import FastAPI, UploadFile, File, Header, HTTPException, Depends
from fastapi.staticfiles import StaticFiles
from fastapi.responses import Response
from pydantic import BaseModel
import db
from extract import extract_text
from grader import grade, make_keywords

ADMIN_KEY = os.getenv("ADMIN_KEY", "admin123")
PASS_MARK = float(os.getenv("PASS_MARK", "5"))
app = FastAPI(title="Auto Grader")
db.init()

def admin(x_admin_key: str = Header("")):
    if x_admin_key != ADMIN_KEY:
        raise HTTPException(401, "Wrong admin key")

class KW(BaseModel):
    keywords: list[str]

def read_upload(file: UploadFile, data: bytes):
    try:
        text, method = extract_text(file.filename, data)
    except Exception as e:
        raise HTTPException(400, f"Could not read this file: {e}")
    if not text.strip():
        raise HTTPException(400, "No text found in this file, even with OCR")
    return text, method

@app.get("/api/admin/check", dependencies=[Depends(admin)])
def check(): return {"ok": True}

@app.post("/api/admin/reference", dependencies=[Depends(admin)])
async def upload_reference(file: UploadFile = File(...)):
    text, method = read_upload(file, await file.read())
    kws = make_keywords(text)
    db.run("UPDATE refs SET active=0")
    rid = db.run("INSERT INTO refs(name,text,keywords,active) VALUES(?,?,?,1)",
                 (file.filename, text, json.dumps(kws)))
    return {"id": rid, "name": file.filename, "text": text, "keywords": kws, "method": method}

@app.get("/api/admin/reference", dependencies=[Depends(admin)])
def active_reference():
    r = db.q("SELECT * FROM refs WHERE active=1", one=True)
    if r: r["keywords"] = json.loads(r["keywords"])
    return r or {}

@app.put("/api/admin/reference/{rid}/keywords", dependencies=[Depends(admin)])
def set_keywords(rid: int, body: KW):
    db.run("UPDATE refs SET keywords=? WHERE id=?", (json.dumps(body.keywords), rid))
    return {"ok": True}

@app.get("/api/admin/stats", dependencies=[Depends(admin)])
def stats():
    rows = db.q("SELECT id, filename, score, result, method, words, duration, created FROM subs ORDER BY id")
    ref = db.q("SELECT name FROM refs WHERE active=1", one=True)
    sc = [r["score"] for r in rows]
    res = [json.loads(r["result"]) for r in rows]
    n = len(sc)
    hist = [{"label": f"{i*2}-{i*2+2}", "n": 0} for i in range(5)]
    for s in sc: hist[min(int(s // 2), 4)]["n"] += 1
    avg = lambda k: round(sum(r.get(k, 0) for r in res) / n, 1) if n else 0
    times = [r["duration"] for r in rows if r["duration"]]
    missed = Counter(k for r in res for k in r.get("missed", []))
    mix = Counter(l for r in res for l in r.get("labels", []))
    return {"n": n,
            "avg": round(sum(sc) / n, 1) if n else None,
            "median": round(statistics.median(sc), 1) if n else None,
            "best": max(sc) if n else None, "worst": min(sc) if n else None,
            "pass_rate": round(100 * sum(s >= PASS_MARK for s in sc) / n) if n else None,
            "ocr": sum(r["method"] == "ocr" for r in rows),
            "avg_time": round(sum(times) / len(times), 1) if times else None,
            "hist": hist,
            "comps": {"Keywords": avg("kw"), "Meaning": avg("meaning"), "Framing": avg("framing")},
            "missed": missed.most_common(8),
            "mix": {k: mix.get(k, 0) for k in ("correct", "partial", "wrong")},
            "points": [{k: r[k] for k in ("id", "filename", "score", "words", "method", "created")} for r in rows],
            "pass_mark": PASS_MARK,
            "reference": ref["name"] if ref else None}

@app.get("/api/admin/export.csv", dependencies=[Depends(admin)])
def export_csv():
    import csv, io
    buf = io.StringIO(); w = csv.writer(buf)
    w.writerow(["id", "file", "score", "keywords", "meaning", "framing", "source", "words", "grading_seconds", "submitted"])
    for r in db.q("SELECT * FROM subs ORDER BY id"):
        x = json.loads(r["result"])
        w.writerow([r["id"], r["filename"], r["score"], x.get("kw"), x.get("meaning"), x.get("framing"),
                    r["method"], r["words"], r["duration"], r["created"]])
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": "attachment; filename=submissions.csv"})

@app.get("/api/admin/submissions", dependencies=[Depends(admin)])
def submissions():
    return db.q("SELECT id, filename, score, method, words, created FROM subs ORDER BY id DESC")

@app.get("/api/admin/submissions/{sid}", dependencies=[Depends(admin)])
def submission(sid: int):
    s = db.q("SELECT * FROM subs WHERE id=?", (sid,), one=True)
    if not s: raise HTTPException(404, "Not found")
    return {"id": sid, "filename": s["filename"], "text": s["text"], "method": s["method"],
            **json.loads(s["result"])}

@app.post("/api/submit")
async def submit(file: UploadFile = File(...)):
    ref = db.q("SELECT * FROM refs WHERE active=1", one=True)
    if not ref: raise HTTPException(400, "The admin has not uploaded a reference yet")
    text, method = read_upload(file, await file.read())
    t0 = time.perf_counter()
    res = grade(ref["text"], json.loads(ref["keywords"]), text)
    dur = round(time.perf_counter() - t0, 1)
    sid = db.run("INSERT INTO subs(filename,text,result,score,method,words,duration) VALUES(?,?,?,?,?,?,?)",
                 (file.filename, text, json.dumps(res), res["final"], method, len(text.split()), dur))
    return {"id": sid, "filename": file.filename, "text": text, "method": method, **res}

app.mount("/", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "..", "frontend"), html=True))