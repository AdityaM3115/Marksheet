import json, os, re, ollama
from rapidfuzz import fuzz

MODEL = os.getenv("OLLAMA_MODEL", "gemma3:4b")
W_KW, W_MEANING, W_FRAMING = 0.3, 0.5, 0.2

def llm_json(prompt: str) -> dict:
    r = ollama.chat(model=MODEL, format="json",
                    messages=[{"role": "user", "content": prompt}],
                    options={"temperature": 0, "num_ctx": 8192})
    try:
        return json.loads(r["message"]["content"])
    except Exception:
        return {}

def make_keywords(text: str) -> list[str]:
    out = llm_json('Extract 10-15 key technical terms or phrases from this answer. '
                   f'Return JSON {{"keywords": [...]}}.\n\n{text}')
    return [k for k in out.get("keywords", []) if isinstance(k, str)]

def split_sentences(t: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", t) if len(s.strip()) > 3]

def keyword_match(ans: str, kws: list[str]):
    a = ans.lower()
    hit = [k for k in kws if k.lower() in a or fuzz.partial_ratio(k.lower(), a) >= 90]
    return hit, [k for k in kws if k not in hit]

def _num(v):
    try: return max(0.0, min(10.0, float(v)))
    except Exception: return 0.0

LABELS = ("correct", "partial", "wrong")

def _list(v):
    return [str(x) for x in v][:4] if isinstance(v, list) else []

def grade(ref_text: str, kws: list[str], ans: str) -> dict:
    sents = split_sentences(ans)
    numbered = "\n".join(f"{i}: {s}" for i, s in enumerate(sents))
    out = llm_json(f"""You are a fair examiner. Compare the STUDENT ANSWER to the REFERENCE ANSWER.
Judge meaning, not exact wording.

REFERENCE ANSWER:
{ref_text}

STUDENT ANSWER (numbered sentences):
{numbered}

Return JSON exactly like:
{{"labels": {{"0": "correct", "1": "partial", "2": "wrong"}}, "meaning_score": 0-10, "framing_score": 0-10,
 "strengths": ["short point", "short point"], "improvements": ["short point", "short point"], "feedback": "1-2 sentence summary"}}
Every sentence number must appear in labels. Labels: correct, partial, wrong. Max 3 short points each in strengths and improvements.""")
    hit, missed = keyword_match(ans, kws)
    kw = len(hit) / max(len(kws), 1) * 10
    m, f = _num(out.get("meaning_score")), _num(out.get("framing_score"))
    raw = out.get("labels", {})
    if not isinstance(raw, dict): raw = {}
    labels = [raw.get(str(i)) if raw.get(str(i)) in LABELS else "partial" for i in range(len(sents))]
    return {"sents": sents, "labels": labels,
            "counts": {k: labels.count(k) for k in LABELS},
            "hit": hit, "missed": missed,
            "kw": round(kw, 1), "meaning": m, "framing": f,
            "final": round(W_KW * kw + W_MEANING * m + W_FRAMING * f, 1),
            "strengths": _list(out.get("strengths")), "improvements": _list(out.get("improvements")),
            "feedback": out.get("feedback", "")}