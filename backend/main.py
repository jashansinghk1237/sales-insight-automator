import io
import os
import re
import logging
from contextlib import asynccontextmanager

import pandas as pd
import google.generativeai as genai
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

from fastapi import FastAPI, File, UploadFile, Form, HTTPException, Depends, Request, Security
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security.api_key import APIKeyHeader

from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from dotenv import load_dotenv

# ─── Config ────────────────────────────────────────────────────────────────────
load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
APP_API_KEY    = os.getenv("APP_API_KEY", "change-me-in-production")
SMTP_HOST      = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT      = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER      = os.getenv("SMTP_USER", "")
SMTP_PASS      = os.getenv("SMTP_PASS", "")
SMTP_FROM      = os.getenv("SMTP_FROM", SMTP_USER)
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "*").split(",")
MAX_FILE_BYTES  = 10 * 1024 * 1024  # 10 MB

genai.configure(api_key=GEMINI_API_KEY)

# ─── Rate Limiter ───────────────────────────────────────────────────────────────
limiter = Limiter(key_func=get_remote_address, default_limits=["100/hour"])

# ─── API Key Auth ───────────────────────────────────────────────────────────────
api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)

async def require_api_key(key: str = Security(api_key_header)):
    if not key or key != APP_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid or missing API key.")
    return key

# ─── App ────────────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Sales Insight Automator API starting up.")
    yield
    logger.info("Shutting down.")

app = FastAPI(
    title="Sales Insight Automator",
    description="Upload a CSV/XLSX sales file and receive an AI-generated executive summary.",
    version="1.0.0",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

# ─── Helpers ───────────────────────────────────────────────────────────────────
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

def validate_email(email: str) -> str:
    email = email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail="Invalid email address.")
    return email

def parse_file(content: bytes, filename: str) -> pd.DataFrame:
    try:
        if filename.endswith(".csv"):
            return pd.read_csv(io.BytesIO(content))
        return pd.read_excel(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse file: {exc}")

def build_ai_prompt(df: pd.DataFrame) -> str:
    sample_csv = df.head(50).to_csv(index=False)
    stats = df.describe(include="all").to_string()
    shape = f"{df.shape[0]} rows x {df.shape[1]} columns"
    columns = ", ".join(df.columns.tolist())
    return f"""You are a senior business analyst presenting to the C-suite.

Dataset: {shape}
Columns: {columns}

--- DATA SAMPLE (first 50 rows) ---
{sample_csv}

--- STATISTICAL OVERVIEW ---
{stats}
--- END ---

Write a professional, concise executive summary (400-600 words) covering:
1. Key Performance Highlights
2. Revenue Analysis
3. Segment / Regional Breakdown
4. Trends & Concerns
5. Recommended Next Steps (2-3 actionable items)

Tone: authoritative, data-driven, jargon-free. Use plain text only."""

def generate_summary(df: pd.DataFrame) -> str:
    if not GEMINI_API_KEY:
        raise HTTPException(status_code=503, detail="AI service is not configured.")
    prompt = build_ai_prompt(df)
    model = genai.GenerativeModel("gemini-1.5-flash")
    try:
        response = model.generate_content(prompt)
        return response.text
    except Exception as exc:
        logger.error("Gemini error: %s", exc)
        raise HTTPException(status_code=502, detail="AI generation failed. Please retry.")

def send_email(to: str, summary: str, filename: str) -> None:
    if not (SMTP_USER and SMTP_PASS):
        raise HTTPException(status_code=503, detail="Email service is not configured.")

    subject = f"Sales Insight Report - {filename}"
    html_body = f"""<!DOCTYPE html>
<html>
<head><meta charset="UTF-8">
<style>
  body {{ font-family: Georgia, serif; background: #f9f9f9; margin: 0; padding: 0; }}
  .wrapper {{ max-width: 680px; margin: 40px auto; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,.08); }}
  .header {{ background: #0f172a; padding: 32px 40px; }}
  .header h1 {{ color: #e2e8f0; font-size: 22px; margin: 0; }}
  .header p  {{ color: #94a3b8; font-size: 13px; margin: 6px 0 0; }}
  .body {{ padding: 36px 40px; color: #1e293b; line-height: 1.8; font-size: 15px; }}
  .footer {{ background: #f1f5f9; padding: 18px 40px; color: #94a3b8; font-size: 12px; text-align: center; }}
</style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>Sales Insight Report</h1>
      <p>Source file: {filename}</p>
    </div>
    <div class="body">
      <pre style="white-space:pre-wrap;font-family:Georgia,serif">{summary}</pre>
    </div>
    <div class="footer">Generated by Sales Insight Automator</div>
  </div>
</body>
</html>"""

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"]    = SMTP_FROM or SMTP_USER
    msg["To"]      = to
    msg.attach(MIMEText(summary, "plain"))
    msg.attach(MIMEText(html_body, "html"))

    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.login(SMTP_USER, SMTP_PASS)
            server.sendmail(SMTP_FROM or SMTP_USER, to, msg.as_string())
        logger.info("Email delivered to %s", to)
    except smtplib.SMTPAuthenticationError:
        raise HTTPException(status_code=502, detail="SMTP authentication failed.")
    except smtplib.SMTPException as exc:
        logger.error("SMTP error: %s", exc)
        raise HTTPException(status_code=502, detail="Failed to deliver email.")

# ─── Routes ────────────────────────────────────────────────────────────────────
@app.get("/", tags=["Health"])
async def health():
    return {"status": "ok", "service": "Sales Insight Automator"}

@app.post("/analyze", tags=["Analysis"], dependencies=[Depends(require_api_key)])
@limiter.limit("10/minute")
async def analyze(
    request: Request,
    file: UploadFile = File(...),
    email: str = Form(...),
):
    recipient = validate_email(email)

    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided.")
    lower_name = file.filename.lower()
    if not (lower_name.endswith(".csv") or lower_name.endswith(".xlsx")):
        raise HTTPException(status_code=415, detail="Only .csv and .xlsx files are accepted.")

    content = await file.read()
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the 10 MB limit.")

    df      = parse_file(content, lower_name)
    summary = generate_summary(df)
    send_email(recipient, summary, file.filename)

    return {
        "status": "success",
        "message": f"Report generated and sent to {recipient}.",
        "rows_processed": len(df),
    }