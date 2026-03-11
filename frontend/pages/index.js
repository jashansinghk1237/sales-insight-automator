import { useState, useRef, useCallback } from "react";
import Head from "next/head";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const API_KEY = process.env.NEXT_PUBLIC_API_KEY || "";

const ACCEPTED = [".csv", ".xlsx"];

function FileDropZone({ file, onFile, disabled }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragging(false);
      const dropped = e.dataTransfer.files[0];
      if (dropped) onFile(dropped);
    },
    [onFile]
  );

  const handleChange = (e) => {
    if (e.target.files[0]) onFile(e.target.files[0]);
  };

  return (
    <div
      onClick={() => !disabled && inputRef.current?.click()}
      onDragOver={(e) => { e.preventDefault(); !disabled && setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={disabled ? undefined : handleDrop}
      style={{
        border: `2px dashed ${dragging ? "#c8a96e" : file ? "#4ade80" : "#334155"}`,
        borderRadius: "12px",
        padding: "40px 24px",
        textAlign: "center",
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "all .2s ease",
        background: dragging ? "rgba(200,169,110,.06)" : file ? "rgba(74,222,128,.04)" : "rgba(15,23,42,.4)",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(",")}
        style={{ display: "none" }}
        onChange={handleChange}
        disabled={disabled}
      />
      {file ? (
        <>
          <div style={{ fontSize: 36, marginBottom: 8 }}>📊</div>
          <p style={{ color: "#4ade80", fontWeight: 600, margin: "0 0 4px" }}>{file.name}</p>
          <p style={{ color: "#64748b", fontSize: 13, margin: 0 }}>
            {(file.size / 1024).toFixed(1)} KB — click to replace
          </p>
        </>
      ) : (
        <>
          <div style={{ fontSize: 36, marginBottom: 12 }}>⬆️</div>
          <p style={{ color: "#cbd5e1", fontWeight: 600, margin: "0 0 6px", fontSize: 15 }}>
            Drop your sales file here
          </p>
          <p style={{ color: "#475569", fontSize: 13, margin: 0 }}>
            Supports <strong style={{ color: "#94a3b8" }}>.csv</strong> and{" "}
            <strong style={{ color: "#94a3b8" }}>.xlsx</strong> &bull; max 10 MB
          </p>
        </>
      )}
    </div>
  );
}

function Spinner() {
  return (
    <div style={{ display: "inline-block", width: 18, height: 18, verticalAlign: "middle", marginRight: 8 }}>
      <svg viewBox="0 0 24 24" fill="none" style={{ animation: "spin 1s linear infinite", width: "100%", height: "100%" }}>
        <circle cx="12" cy="12" r="10" stroke="#c8a96e" strokeWidth="3" strokeDasharray="50" strokeDashoffset="12" strokeLinecap="round" />
      </svg>
    </div>
  );
}

const STAGES = [
  { id: "upload",  label: "Uploading file" },
  { id: "analyze", label: "AI analysis in progress" },
  { id: "email",   label: "Sending report" },
];

export default function Home() {
  const [file, setFile]       = useState(null);
  const [email, setEmail]     = useState("");
  const [status, setStatus]   = useState("idle"); // idle | loading | success | error
  const [stage, setStage]     = useState(0);
  const [message, setMessage] = useState("");

  const isValid = file && email.includes("@");

  const handleSubmit = async () => {
    if (!isValid || status === "loading") return;

    setStatus("loading");
    setStage(0);
    setMessage("");

    const form = new FormData();
    form.append("file", file);
    form.append("email", email);

    // Simulate stage progression
    const stageTimer1 = setTimeout(() => setStage(1), 1200);
    const stageTimer2 = setTimeout(() => setStage(2), 3500);

    try {
      const res = await fetch(`${API_URL}/analyze`, {
        method: "POST",
        headers: { "X-API-Key": API_KEY },
        body: form,
      });

      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.detail || "Something went wrong.");
      }

      setStatus("success");
      setMessage(data.message || "Report sent successfully.");
    } catch (err) {
      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      setStatus("error");
      setMessage(err.message);
    }
  };

  const reset = () => {
    setFile(null);
    setEmail("");
    setStatus("idle");
    setStage(0);
    setMessage("");
  };

  return (
    <>
      <Head>
        <title>Sales Insight Automator — Rabbitt AI</title>
        <meta name="description" content="Upload your sales data and get an AI-generated executive summary in your inbox." />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="true" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=DM+Sans:wght@300;400;500;600&display=swap"
          rel="stylesheet"
        />
      </Head>

      <style>{`
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html, body { min-height: 100vh; }
        body {
          background: #080e1a;
          color: #e2e8f0;
          font-family: 'DM Sans', sans-serif;
          -webkit-font-smoothing: antialiased;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(18px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulse {
          0%, 100% { opacity: .4; }
          50%       { opacity: 1; }
        }
        .fade-up { animation: fadeUp .55s cubic-bezier(.22,.68,0,1.2) both; }
        input[type="email"] {
          width: 100%;
          background: rgba(15,23,42,.6);
          border: 1.5px solid #1e293b;
          border-radius: 10px;
          padding: 14px 16px;
          color: #e2e8f0;
          font-family: 'DM Sans', sans-serif;
          font-size: 15px;
          outline: none;
          transition: border-color .2s;
        }
        input[type="email"]::placeholder { color: #475569; }
        input[type="email"]:focus { border-color: #c8a96e; }
        .btn {
          width: 100%;
          padding: 15px;
          border: none;
          border-radius: 10px;
          font-family: 'DM Sans', sans-serif;
          font-size: 15px;
          font-weight: 600;
          letter-spacing: .3px;
          cursor: pointer;
          transition: all .2s;
        }
        .btn-primary {
          background: linear-gradient(135deg, #c8a96e 0%, #a07c4a 100%);
          color: #0f172a;
        }
        .btn-primary:hover:not(:disabled) { filter: brightness(1.1); transform: translateY(-1px); }
        .btn-primary:disabled { opacity: .45; cursor: not-allowed; transform: none; }
        .btn-ghost {
          background: transparent;
          border: 1.5px solid #334155;
          color: #94a3b8;
          margin-top: 12px;
        }
        .btn-ghost:hover { border-color: #c8a96e; color: #c8a96e; }
        .stage-dot {
          width: 8px; height: 8px;
          border-radius: 50%;
          background: #1e293b;
          transition: background .3s;
        }
        .stage-dot.active { background: #c8a96e; animation: pulse 1.2s infinite; }
        .stage-dot.done   { background: #4ade80; animation: none; }
        .grid-bg {
          position: fixed; inset: 0; pointer-events: none; z-index: 0;
          background-image:
            linear-gradient(rgba(200,169,110,.025) 1px, transparent 1px),
            linear-gradient(90deg, rgba(200,169,110,.025) 1px, transparent 1px);
          background-size: 60px 60px;
        }
        .glow {
          position: fixed; width: 600px; height: 600px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(200,169,110,.07) 0%, transparent 70%);
          pointer-events: none; z-index: 0;
          top: -200px; left: 50%; transform: translateX(-50%);
        }
      `}</style>

      <div className="grid-bg" />
      <div className="glow" />

      <main style={{ position: "relative", zIndex: 1, minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 20px" }}>

        {/* Logo / Brand */}
        <div className="fade-up" style={{ textAlign: "center", marginBottom: 48, animationDelay: "0s" }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 10,
            background: "rgba(200,169,110,.08)",
            border: "1px solid rgba(200,169,110,.2)",
            borderRadius: 999, padding: "6px 18px",
            marginBottom: 24, fontSize: 13, color: "#c8a96e", letterSpacing: ".6px",
            textTransform: "uppercase", fontWeight: 600,
          }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#4ade80", animation: "pulse 2s infinite" }} />
            Rabbitt AI · Sales Intelligence
          </div>
          <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(32px,5vw,50px)", fontWeight: 700, lineHeight: 1.15, color: "#f8fafc", marginBottom: 14 }}>
            Sales Insight<br />
            <span style={{ color: "#c8a96e" }}>Automator</span>
          </h1>
          <p style={{ color: "#64748b", maxWidth: 400, margin: "0 auto", lineHeight: 1.7, fontSize: 15 }}>
            Upload your quarterly CSV or Excel file. Our AI distills it into a sharp executive brief — delivered straight to your inbox.
          </p>
        </div>

        {/* Card */}
        <div
          className="fade-up"
          style={{
            width: "100%", maxWidth: 480,
            background: "rgba(15,23,42,.8)",
            border: "1px solid #1e293b",
            borderRadius: 18,
            padding: "36px 32px",
            backdropFilter: "blur(12px)",
            animationDelay: ".12s",
          }}
        >
          {status === "success" ? (
            <div style={{ textAlign: "center", padding: "20px 0" }}>
              <div style={{ fontSize: 52, marginBottom: 18 }}>✅</div>
              <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 24, marginBottom: 10, color: "#f8fafc" }}>Report Delivered!</h2>
              <p style={{ color: "#64748b", lineHeight: 1.7, marginBottom: 28 }}>{message}</p>
              <button className="btn btn-primary" onClick={reset}>Analyze Another File</button>
            </div>
          ) : (
            <>
              <h2 style={{ fontSize: 17, fontWeight: 600, marginBottom: 24, color: "#cbd5e1" }}>
                Generate Executive Summary
              </h2>

              {/* File Drop */}
              <div style={{ marginBottom: 18 }}>
                <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#64748b", marginBottom: 8, textTransform: "uppercase", letterSpacing: ".5px" }}>
                  Sales Data File
                </label>
                <FileDropZone file={file} onFile={setFile} disabled={status === "loading"} />
              </div>

              {/* Email */}
              <div style={{ marginBottom: 24 }}>
                <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#64748b", marginBottom: 8, textTransform: "uppercase", letterSpacing: ".5px" }}>
                  Recipient Email
                </label>
                <input
                  type="email"
                  placeholder="exec@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={status === "loading"}
                />
              </div>

              {/* Loading Stages */}
              {status === "loading" && (
                <div style={{ marginBottom: 20, padding: "16px 20px", background: "rgba(200,169,110,.05)", border: "1px solid rgba(200,169,110,.15)", borderRadius: 10 }}>
                  {STAGES.map((s, i) => (
                    <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 0" }}>
                      <div className={`stage-dot ${i < stage ? "done" : i === stage ? "active" : ""}`} />
                      <span style={{ fontSize: 14, color: i < stage ? "#4ade80" : i === stage ? "#c8a96e" : "#334155", transition: "color .3s" }}>
                        {i < stage ? "✓ " : ""}{s.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Error */}
              {status === "error" && (
                <div style={{ marginBottom: 20, padding: "14px 18px", background: "rgba(239,68,68,.07)", border: "1px solid rgba(239,68,68,.25)", borderRadius: 10, fontSize: 14, color: "#f87171" }}>
                  ⚠️ {message}
                </div>
              )}

              {/* Submit */}
              <button
                className="btn btn-primary"
                onClick={handleSubmit}
                disabled={!isValid || status === "loading"}
              >
                {status === "loading" ? (
                  <><Spinner /> Processing…</>
                ) : (
                  "Generate & Send Report →"
                )}
              </button>

              {status === "error" && (
                <button className="btn btn-ghost" onClick={reset}>Reset</button>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <p className="fade-up" style={{ marginTop: 32, color: "#1e293b", fontSize: 13, animationDelay: ".25s" }}>
          Powered by Gemini AI &bull; End-to-end encrypted &bull; Files not stored
        </p>
      </main>
    </>
  );
}
