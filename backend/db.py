import sqlite3, os
DB = os.path.join(os.path.dirname(__file__), "grader.db")

def conn():
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    return c

def init():
    with conn() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS refs(id INTEGER PRIMARY KEY, name TEXT, text TEXT, keywords TEXT, active INT DEFAULT 0);
        CREATE TABLE IF NOT EXISTS subs(id INTEGER PRIMARY KEY, filename TEXT, text TEXT, result TEXT, score REAL,
                                        created TEXT DEFAULT CURRENT_TIMESTAMP);""")
        for col, typ in [("method", "TEXT"), ("words", "INT"), ("duration", "REAL")]:
            try: c.execute(f"ALTER TABLE subs ADD COLUMN {col} {typ}")
            except sqlite3.OperationalError: pass      # column already exists

def q(sql, args=(), one=False):
    with conn() as c:
        rows = [dict(r) for r in c.execute(sql, args).fetchall()]
    return (rows[0] if rows else None) if one else rows

def run(sql, args=()):
    with conn() as c:
        return c.execute(sql, args).lastrowid
