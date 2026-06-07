import * as faceapi from "@vladmandic/face-api";
import { useEffect, useRef, useState, useCallback } from "react";

const DEFAULT_IP = "192.168.31.146";
const UNLOCK_COOLDOWN = 4000;
const BUZZ_DISCONNECT_MS = 800; // how long stream stays off while buzz runs

const S = {
  IDLE: "idle",
  CONNECTING: "connecting",
  CONNECTED: "connected",
  ERROR: "error",
  LOADING: "loading_models",
  BUZZING: "buzzing",
};

/* ── tiny helpers ─────────────────────────────── */
const mono = "'JetBrains Mono','Fira Code',monospace";

function cls(base, map) {
  return [base, ...Object.entries(map).filter(([, v]) => v).map(([k]) => k)].join(" ");
}

function GlowDot({ color = "#4ade80", pulse = false }) {
  return (
    <span style={{
      display: "inline-block", width: 8, height: 8, borderRadius: "50%",
      background: color,
      boxShadow: `0 0 6px ${color}`,
      animation: pulse ? "blink 1.2s step-start infinite" : "none",
      flexShrink: 0,
    }} />
  );
}

function Chip({ color = "#4ade80", bg = "#0d2e1a", border = "#166534", children }) {
  return (
    <span style={{
      fontFamily: mono, fontSize: 11, fontWeight: 700,
      letterSpacing: "0.08em", padding: "2px 9px", borderRadius: 4,
      color, background: bg, border: `1px solid ${border}`,
      whiteSpace: "nowrap",
    }}>
      {children}
    </span>
  );
}

function LogLine({ line }) {
  const colors = { ok: "#4ade80", err: "#f87171", warn: "#fbbf24", info: "#60a5fa", dim: "#444" };
  return (
    <div style={{ fontFamily: mono, fontSize: 11, lineHeight: "18px", color: colors[line.type] || "#666", display: "flex", gap: 8 }}>
      <span style={{ color: "#333", flexShrink: 0 }}>{line.ts}</span>
      <span>{line.msg}</span>
    </div>
  );
}

/* ── inline name capture modal (no browser popup) ─ */
function CaptureModal({ onConfirm, onCancel }) {
  const [name, setName] = useState("");
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const submit = () => { if (name.trim()) onConfirm(name.trim()); };

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 200, backdropFilter: "blur(2px)",
    }}>
      <div style={{
        background: "#0d0d0d", border: "1px solid #4ade80",
        borderRadius: 4, padding: "28px 32px", width: 360,
        boxShadow: "0 0 40px rgba(74,222,128,0.15)",
        fontFamily: mono,
      }}>
        <div style={{ color: "#4ade80", fontSize: 11, letterSpacing: "0.12em", marginBottom: 18 }}>
          ▶ REGISTER NEW IDENTITY
        </div>
        <div style={{ color: "#555", fontSize: 11, marginBottom: 8 }}>SUBJECT NAME</div>
        <input
          ref={inputRef}
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") submit(); if (e.key === "Escape") onCancel(); }}
          placeholder="e.g. John Doe"
          style={{
            width: "100%", background: "#111", border: "1px solid #333",
            borderBottom: "1px solid #4ade80", borderRadius: 0,
            padding: "10px 12px", color: "#e5e5e5", fontFamily: mono,
            fontSize: 14, outline: "none", marginBottom: 20,
          }}
        />
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onCancel} style={{
            background: "transparent", border: "1px solid #333", borderRadius: 4,
            padding: "8px 18px", color: "#555", fontFamily: mono, fontSize: 12, cursor: "pointer",
          }}>ESC / CANCEL</button>
          <button onClick={submit} disabled={!name.trim()} style={{
            background: name.trim() ? "#0d2e1a" : "#111",
            border: "1px solid " + (name.trim() ? "#4ade80" : "#333"),
            borderRadius: 4, padding: "8px 18px",
            color: name.trim() ? "#4ade80" : "#333",
            fontFamily: mono, fontSize: 12, fontWeight: 700, cursor: name.trim() ? "pointer" : "not-allowed",
          }}>⏎ CONFIRM</button>
        </div>
      </div>
    </div>
  );
}

/* ── confirm modal (replaces window.confirm) ─────── */
function ConfirmModal({ message, onYes, onNo }) {
  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 200, backdropFilter: "blur(2px)",
    }}>
      <div style={{
        background: "#0d0d0d", border: "1px solid #f87171",
        borderRadius: 4, padding: "28px 32px", width: 360,
        boxShadow: "0 0 40px rgba(248,113,113,0.12)",
        fontFamily: mono,
      }}>
        <div style={{ color: "#f87171", fontSize: 11, letterSpacing: "0.12em", marginBottom: 16 }}>⚠ CONFIRM ACTION</div>
        <div style={{ color: "#aaa", fontSize: 13, marginBottom: 24 }}>{message}</div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onNo} style={{
            background: "transparent", border: "1px solid #333", borderRadius: 4,
            padding: "8px 18px", color: "#555", fontFamily: mono, fontSize: 12, cursor: "pointer",
          }}>CANCEL</button>
          <button onClick={onYes} style={{
            background: "#2e0d0d", border: "1px solid #f87171", borderRadius: 4,
            padding: "8px 18px", color: "#f87171", fontFamily: mono, fontSize: 12, fontWeight: 700, cursor: "pointer",
          }}>DELETE</button>
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════ */
export default function App() {
  const videoRef = useRef(null);
  const overlayRef = useRef(null);
  const matcherRef = useRef(null);
  const lastBuzzRef = useRef(0);
  const intervalRef = useRef(null);
  const imgRef = useRef(null);
  const canvasRef = useRef(null);
  const logEndRef = useRef(null);

  const [ip, setIp] = useState(DEFAULT_IP);
  const [ipInput, setIpInput] = useState(DEFAULT_IP);
  const [status, setStatus] = useState(S.IDLE);
  const [faces, setFaces] = useState([]);
  const [modelsOk, setModelsOk] = useState(false);
  const [detections, setDetections] = useState([]);
  const [unlocking, setUnlocking] = useState(false);
  const [tab, setTab] = useState("camera");
  const [logs, setLogs] = useState([]);
  const [captureModal, setCaptureModal] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null); // {message, onYes}
  const [scanline, setScanline] = useState(0);

  /* scanline animation */
  useEffect(() => {
    const t = setInterval(() => setScanline(p => (p + 1) % 100), 30);
    return () => clearInterval(t);
  }, []);

  const addLog = useCallback((msg, type = "info") => {
    const ts = new Date().toTimeString().slice(0, 8);
    setLogs(p => [...p.slice(-80), { ts, msg, type }]);
    setTimeout(() => logEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }, []);

  /* load models on mount */
  useEffect(() => {
    const stored = JSON.parse(localStorage.getItem("faces") || "[]");
    setFaces(stored);
    rebuildMatcher(stored);
    addLog("System initialised", "dim");
    addLog("Loading face detection models...", "info");
    setStatus(S.LOADING);

    Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
      faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
      faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    ]).then(() => {
      setModelsOk(true);
      setStatus(S.IDLE);
      addLog("Models loaded — ready", "ok");
    }).catch(() => {
      setStatus(S.ERROR);
      addLog("ERROR: Failed to load models", "err");
    });
  }, []);

  function rebuildMatcher(faceList) {
    if (!faceList.length) { matcherRef.current = null; return; }
    const grouped = {};
    faceList.forEach(f => {
      if (!grouped[f.name]) grouped[f.name] = [];
      grouped[f.name].push(new Float32Array(f.descriptor));
    });
    const labeled = Object.entries(grouped).map(
      ([name, descs]) => new faceapi.LabeledFaceDescriptors(name, descs)
    );
    matcherRef.current = new faceapi.FaceMatcher(labeled, 0.6);
  }

  /* ── connect ────────────────────────────── */
  const handleConnect = useCallback(() => {
    if (!modelsOk) { addLog("WARN: Models not ready yet", "warn"); return; }
    const targetIp = ipInput.trim();
    if (!targetIp) return;

    setIp(targetIp);
    setStatus(S.CONNECTING);
    addLog(`Connecting to http://${targetIp}/stream ...`, "info");

    if (intervalRef.current) clearInterval(intervalRef.current);

    const img = imgRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    img.crossOrigin = "anonymous";
    img.src = "";
    img.onerror = () => {
      setStatus(S.ERROR);
      addLog(`ERROR: Cannot reach ${targetIp}`, "err");
    };
    img.onload = () => {
      setStatus(S.CONNECTED);
      addLog(`Stream live @ ${targetIp}`, "ok");

      (function renderLoop() {
        if (img.complete && img.naturalWidth > 0)
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        requestAnimationFrame(renderLoop);
      })();

      setTimeout(() => {
        const stream = canvas.captureStream(30);
        videoRef.current.srcObject = stream;
        videoRef.current.addEventListener("playing", startRecognition, { once: true });
        videoRef.current.play().catch(() => { });
      }, 1000);
    };

    img.src = `http://${targetIp}/stream`;
  }, [ipInput, modelsOk]);

  /* ── recognition loop ───────────────────── */
  function startRecognition() {
    if (intervalRef.current) clearInterval(intervalRef.current);
    addLog("Face recognition loop started", "ok");
    const video = videoRef.current;
    const overlay = overlayRef.current;
    overlay.width = video.videoWidth || 640;
    overlay.height = video.videoHeight || 480;
    faceapi.matchDimensions(overlay, { width: overlay.width, height: overlay.height });

    intervalRef.current = setInterval(async () => {
      const dets = await faceapi
        .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceDescriptors();

      const resized = faceapi.resizeResults(dets, { width: overlay.width, height: overlay.height });
      const ctx = overlay.getContext("2d");
      ctx.clearRect(0, 0, overlay.width, overlay.height);

      const results = resized.map(face => {
        const box = face.detection.box;
        let label = "UNKNOWN";
        let known = false;

        if (matcherRef.current) {
          const r = matcherRef.current.findBestMatch(face.descriptor);
          if (r.label !== "unknown") { label = r.label.toUpperCase(); known = true; }
        }

        const col = known ? "#4ade80" : "#f87171";
        const dim = known ? "rgba(74,222,128,0.08)" : "rgba(248,113,113,0.08)";

        /* fill */
        ctx.fillStyle = dim;
        ctx.fillRect(box.x, box.y, box.width, box.height);

        /* border with corner marks */
        const m = 14;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        [[box.x, box.y], [box.x + box.width, box.y],
        [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]].forEach(([cx, cy]) => {
          const sx = cx === box.x ? 1 : -1;
          const sy = cy === box.y ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(cx, cy + sy * m); ctx.lineTo(cx, cy); ctx.lineTo(cx + sx * m, cy);
          ctx.stroke();
        });

        /* label tag */
        ctx.font = `bold 12px ${mono}`;
        const tw = ctx.measureText(label).width + 16;
        ctx.fillStyle = col;
        ctx.fillRect(box.x, box.y - 22, tw, 20);
        ctx.fillStyle = "#000";
        ctx.fillText(label, box.x + 8, box.y - 7);

        if (known) doUnlock();
        return { label, known };
      });

      setDetections(results);
    }, 200);
  }

  /* ── unlock: disconnect stream → buzz → reconnect ── */
  async function doUnlock() {
    const now = Date.now();
    if (now - lastBuzzRef.current < UNLOCK_COOLDOWN) return;
    lastBuzzRef.current = now;
    setUnlocking(true);
    addLog("ACCESS GRANTED — buzzing door...", "ok");

    const img = imgRef.current;
    const currentSrc = img.src;

    // 1. disconnect stream so ESP32 loop can handle /buzz
    img.src = "";
    await new Promise(r => setTimeout(r, BUZZ_DISCONNECT_MS));

    // 2. call buzz
    try {
      await fetch(`http://${ip}/buzz`, { signal: AbortSignal.timeout(3000) });
      addLog("Buzz OK", "ok");
    } catch {
      addLog("Buzz sent (no response expected from looping server)", "warn");
    }

    // 3. small pause then reconnect stream
    await new Promise(r => setTimeout(r, 300));
    img.src = currentSrc;

    setTimeout(() => setUnlocking(false), UNLOCK_COOLDOWN);
  }

  /* manual buzz button */
  async function manualBuzz() {
    if (status !== S.CONNECTED || unlocking) return;
    addLog("MANUAL BUZZ triggered", "warn");
    await doUnlock();
  }

  /* ── capture face ───────────────────────── */
  async function captureFace(name) {
    setCaptureModal(false);
    addLog(`Capturing face for: ${name}`, "info");
    try {
      const det = await faceapi
        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceDescriptor();

      if (!det) { addLog("ERROR: No face detected in frame", "err"); return; }

      const updated = [...faces, { name, descriptor: Array.from(det.descriptor) }];
      localStorage.setItem("faces", JSON.stringify(updated));
      setFaces(updated);
      rebuildMatcher(updated);
      addLog(`Identity registered: ${name}`, "ok");
    } catch (e) {
      addLog(`ERROR: Capture failed — ${e.message}`, "err");
    }
  }

  function deleteFace(name) {
    setConfirmModal({
      message: `Delete all samples for "${name}"?`,
      onYes: () => {
        const updated = faces.filter(f => f.name !== name);
        localStorage.setItem("faces", JSON.stringify(updated));
        setFaces(updated);
        rebuildMatcher(updated);
        addLog(`Deleted identity: ${name}`, "warn");
        setConfirmModal(null);
      },
    });
  }

  function clearAll() {
    setConfirmModal({
      message: "Delete ALL registered identities?",
      onYes: () => {
        localStorage.removeItem("faces");
        setFaces([]);
        matcherRef.current = null;
        addLog("All identities purged", "warn");
        setConfirmModal(null);
      },
    });
  }

  /* ── derived ─────────────────────────────── */
  const uniqueNames = [...new Set(faces.map(f => f.name))];

  const statusLabel = {
    [S.IDLE]: { text: "OFFLINE", dot: "#555", pulse: false },
    [S.CONNECTING]: { text: "CONNECTING", dot: "#fbbf24", pulse: true },
    [S.CONNECTED]: { text: "STREAM LIVE", dot: "#4ade80", pulse: true },
    [S.ERROR]: { text: "ERROR", dot: "#f87171", pulse: false },
    [S.LOADING]: { text: "LOADING MODELS", dot: "#fbbf24", pulse: true },
    [S.BUZZING]: { text: "BUZZING", dot: "#60a5fa", pulse: true },
  }[status] || { text: "UNKNOWN", dot: "#555", pulse: false };

  /* ══════════════════════════════════════════ RENDER ══ */
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:ital,wght@0,400;0,700;1,400&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html, body { background: #030303; color: #c0c0c0; font-family: ${mono}; }
        @keyframes blink  { 0%,49%{opacity:1} 50%,100%{opacity:0} }
        @keyframes scan   { 0%{top:0%} 100%{top:100%} }
        @keyframes glow   { 0%,100%{box-shadow:0 0 6px #4ade80} 50%{box-shadow:0 0 18px #4ade80} }
        @keyframes fadeup { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:none} }
        @keyframes ticker { from{opacity:0} to{opacity:1} }
        input:focus { outline: none; border-color: #4ade80 !important; }
        button { transition: opacity .15s; }
        button:hover:not(:disabled) { opacity: .8; }
        ::-webkit-scrollbar { width: 3px; }
        ::-webkit-scrollbar-thumb { background: #222; }
      `}</style>

      {/* hidden stream elements */}
      <img ref={imgRef} src="" alt="" crossOrigin="anonymous"
        style={{ visibility: "hidden", position: "fixed", pointerEvents: "none" }} width={640} height={480} />
      <canvas ref={canvasRef} width={640} height={480}
        style={{ visibility: "hidden", position: "fixed", pointerEvents: "none" }} />

      {captureModal && (
        <CaptureModal onConfirm={captureFace} onCancel={() => setCaptureModal(false)} />
      )}
      {confirmModal && (
        <ConfirmModal message={confirmModal.message} onYes={confirmModal.onYes} onNo={() => setConfirmModal(null)} />
      )}

      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#030303" }}>

        {/* ── top bar ─────────────────────────────── */}
        <div style={{
          display: "flex", alignItems: "center", gap: 16, padding: "10px 20px",
          borderBottom: "1px solid #111", background: "#050505",
          fontFamily: mono, fontSize: 11, color: "#444",
        }}>
          <span style={{ color: "#4ade80", fontWeight: 700, letterSpacing: "0.12em", fontSize: 13 }}>
            ◈ FACEGUARD
          </span>
          <span style={{ color: "#1a1a1a" }}>|</span>
          <GlowDot color={statusLabel.dot} pulse={statusLabel.pulse} />
          <span style={{ color: statusLabel.dot, letterSpacing: "0.1em" }}>{statusLabel.text}</span>
          <span style={{ color: "#1a1a1a" }}>|</span>
          <span>MODELS: <span style={{ color: modelsOk ? "#4ade80" : "#f87171" }}>{modelsOk ? "OK" : "LOADING"}</span></span>
          <span style={{ color: "#1a1a1a" }}>|</span>
          <span>IDs: <span style={{ color: "#aaa" }}>{uniqueNames.length}</span></span>
          {unlocking && <>
            <span style={{ color: "#1a1a1a" }}>|</span>
            <Chip color="#60a5fa" bg="#0d1a2e" border="#1e3a8a">🔓 DOOR OPEN</Chip>
          </>}
          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            {detections.map((d, i) => (
              <Chip key={i}
                color={d.known ? "#4ade80" : "#f87171"}
                bg={d.known ? "#0d2e1a" : "#2e0d0d"}
                border={d.known ? "#166534" : "#991b1b"}
              >{d.known ? "✓" : "?"} {d.label}</Chip>
            ))}
          </div>
        </div>

        {/* ── IP row ──────────────────────────────── */}
        <div style={{
          display: "flex", alignItems: "center", gap: 10, padding: "8px 20px",
          background: "#070707", borderBottom: "1px solid #111", flexWrap: "wrap",
        }}>
          <span style={{ fontSize: 11, color: "#333", letterSpacing: "0.08em" }}>TARGET_IP</span>
          <span style={{ color: "#222" }}>//</span>
          <input
            value={ipInput}
            onChange={e => setIpInput(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleConnect()}
            placeholder="192.168.x.x"
            style={{
              background: "#0d0d0d", border: "none", borderBottom: "1px solid #333",
              padding: "6px 10px", color: "#4ade80", fontFamily: mono, fontSize: 13,
              width: 180,
            }}
          />
          <button onClick={handleConnect}
            disabled={!modelsOk || status === S.CONNECTING}
            style={{
              background: "transparent", border: "1px solid #166534", borderRadius: 3,
              padding: "5px 16px", color: "#4ade80", fontFamily: mono, fontSize: 11,
              fontWeight: 700, letterSpacing: "0.1em",
              cursor: modelsOk && status !== S.CONNECTING ? "pointer" : "not-allowed",
              opacity: modelsOk ? 1 : 0.4,
            }}>
            {status === S.CONNECTING ? "..." : "▶ CONNECT"}
          </button>
          {status === S.CONNECTED && (
            <span style={{ fontSize: 11, color: "#4ade80", animation: "blink 1.2s step-start infinite", letterSpacing: "0.08em" }}>
              ■ LIVE
            </span>
          )}
        </div>

        {/* ── tabs ────────────────────────────────── */}
        <div style={{ display: "flex", borderBottom: "1px solid #111", background: "#050505" }}>
          {[["camera", "[ CAMERA ]"], ["identities", "[ IDENTITIES ]"], ["log", "[ SYSLOG ]"]].map(([t, label]) => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: "10px 20px", background: "transparent", border: "none",
              borderBottom: tab === t ? "2px solid #4ade80" : "2px solid transparent",
              color: tab === t ? "#4ade80" : "#333", fontFamily: mono, fontSize: 11,
              fontWeight: 700, letterSpacing: "0.1em", cursor: "pointer",
            }}>{label}</button>
          ))}
        </div>

        {/* ── main ────────────────────────────────── */}
        <div style={{ flex: 1, display: "flex", gap: 0, overflow: "hidden" }}>

          {/* LEFT: video */}
          {tab === "camera" && (
            <div style={{ flex: "1 1 600px", display: "flex", flexDirection: "column", borderRight: "1px solid #111" }}>

              {/* feed */}
              <div style={{ position: "relative", width: "100%", aspectRatio: "4/3", background: "#000", overflow: "hidden" }}>
                <video ref={videoRef} id="video" autoPlay muted playsInline
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                <canvas ref={overlayRef}
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />

                {/* scanline overlay */}
                <div style={{
                  position: "absolute", inset: 0, pointerEvents: "none",
                  backgroundImage: "repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,0,0,0.08) 2px,rgba(0,0,0,0.08) 4px)",
                }} />

                {/* offline overlay */}
                {status !== S.CONNECTED && (
                  <div style={{
                    position: "absolute", inset: 0, display: "flex", flexDirection: "column",
                    alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.92)",
                    gap: 14,
                  }}>
                    <div style={{ fontSize: 32, filter: "grayscale(1)", opacity: .2 }}>◈</div>
                    <div style={{ fontFamily: mono, fontSize: 12, color: "#333", letterSpacing: "0.1em" }}>
                      {status === S.LOADING ? "LOADING MODELS..." : "AWAITING STREAM"}
                    </div>
                    {status === S.ERROR && (
                      <div style={{ fontFamily: mono, fontSize: 11, color: "#f87171" }}>
                        CONNECTION FAILED
                      </div>
                    )}
                  </div>
                )}

                {/* unlock flash */}
                {unlocking && (
                  <div style={{
                    position: "absolute", inset: 0, border: "2px solid #60a5fa",
                    pointerEvents: "none", animation: "glow 0.8s infinite",
                    display: "flex", alignItems: "flex-end", justifyContent: "center",
                    paddingBottom: 12,
                  }}>
                    <span style={{ fontFamily: mono, fontSize: 12, color: "#60a5fa", letterSpacing: "0.12em", fontWeight: 700 }}>
                      ◈ ACCESS GRANTED — DOOR OPEN
                    </span>
                  </div>
                )}
              </div>

              {/* action bar */}
              <div style={{
                display: "flex", gap: 10, padding: "12px 16px",
                background: "#070707", borderTop: "1px solid #111", flexWrap: "wrap",
              }}>
                <button
                  onClick={() => setCaptureModal(true)}
                  disabled={status !== S.CONNECTED}
                  style={{
                    background: status === S.CONNECTED ? "#0d2e1a" : "#0d0d0d",
                    border: "1px solid " + (status === S.CONNECTED ? "#166534" : "#1a1a1a"),
                    borderRadius: 3, padding: "8px 16px",
                    color: status === S.CONNECTED ? "#4ade80" : "#333",
                    fontFamily: mono, fontWeight: 700, fontSize: 11, letterSpacing: "0.08em",
                    cursor: status === S.CONNECTED ? "pointer" : "not-allowed",
                  }}>
                  + REGISTER FACE
                </button>
                <button
                  onClick={manualBuzz}
                  disabled={status !== S.CONNECTED || unlocking}
                  style={{
                    background: "transparent",
                    border: "1px solid " + (status === S.CONNECTED && !unlocking ? "#1e3a8a" : "#1a1a1a"),
                    borderRadius: 3, padding: "8px 16px",
                    color: status === S.CONNECTED && !unlocking ? "#60a5fa" : "#333",
                    fontFamily: mono, fontSize: 11, letterSpacing: "0.08em",
                    cursor: status === S.CONNECTED && !unlocking ? "pointer" : "not-allowed",
                  }}>
                  🔓 MANUAL BUZZ
                </button>
                <button
                  onClick={clearAll}
                  disabled={!faces.length}
                  style={{
                    background: "transparent",
                    border: "1px solid " + (faces.length ? "#991b1b" : "#1a1a1a"),
                    borderRadius: 3, padding: "8px 16px",
                    color: faces.length ? "#f87171" : "#333",
                    fontFamily: mono, fontSize: 11, letterSpacing: "0.08em",
                    cursor: faces.length ? "pointer" : "not-allowed",
                    marginLeft: "auto",
                  }}>
                  ✕ CLEAR ALL
                </button>
              </div>
            </div>
          )}

          {/* IDENTITIES TAB */}
          {tab === "identities" && (
            <div style={{ flex: 1, padding: 24, overflowY: "auto", maxWidth: 700 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                <span style={{ fontFamily: mono, fontSize: 12, color: "#4ade80", letterSpacing: "0.1em" }}>
                  REGISTERED IDENTITIES ({uniqueNames.length})
                </span>
                <button onClick={clearAll} disabled={!faces.length} style={{
                  background: "transparent", border: "1px solid " + (faces.length ? "#991b1b" : "#222"),
                  borderRadius: 3, padding: "5px 14px",
                  color: faces.length ? "#f87171" : "#333",
                  fontFamily: mono, fontSize: 11, cursor: faces.length ? "pointer" : "not-allowed",
                }}>PURGE ALL</button>
              </div>

              {uniqueNames.length === 0 ? (
                <div style={{ color: "#333", fontFamily: mono, fontSize: 13, marginTop: 40, textAlign: "center" }}>
                  — NO IDENTITIES ENROLLED —
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {uniqueNames.map(name => {
                    const count = faces.filter(f => f.name === name).length;
                    return (
                      <div key={name} style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "12px 16px", background: "#080808",
                        border: "1px solid #111", borderLeft: "3px solid #166534",
                        animation: "fadeup 0.2s ease",
                      }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <div style={{
                            width: 28, height: 28, borderRadius: 2,
                            background: "#0d2e1a", border: "1px solid #166534",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            color: "#4ade80", fontWeight: 700, fontSize: 12, fontFamily: mono,
                          }}>{name[0].toUpperCase()}</div>
                          <span style={{ fontFamily: mono, fontSize: 13, color: "#ccc" }}>{name}</span>
                          <Chip color="#4ade80" bg="#0d2e1a" border="#166534">{count} SAMPLE{count > 1 ? "S" : ""}</Chip>
                        </div>
                        <button onClick={() => deleteFace(name)} style={{
                          background: "transparent", border: "1px solid #991b1b",
                          borderRadius: 3, padding: "4px 12px",
                          color: "#f87171", fontFamily: mono, fontSize: 11, cursor: "pointer",
                        }}>REMOVE</button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SYSLOG TAB */}
          {tab === "log" && (
            <div style={{ flex: 1, padding: "16px 20px", overflowY: "auto", background: "#030303" }}>
              <div style={{ fontFamily: mono, fontSize: 11, color: "#333", marginBottom: 12, letterSpacing: "0.08em" }}>
                SYSTEM LOG — {logs.length} ENTRIES
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                {logs.map((l, i) => <LogLine key={i} line={l} />)}
                <div ref={logEndRef} />
              </div>
            </div>
          )}

          {/* RIGHT: side panel (camera tab only) */}
          {tab === "camera" && (
            <div style={{ width: 240, flexShrink: 0, background: "#050505", borderLeft: "1px solid #111", display: "flex", flexDirection: "column" }}>

              {/* status panel */}
              <div style={{ padding: "14px 16px", borderBottom: "1px solid #111" }}>
                <div style={{ fontSize: 10, color: "#333", letterSpacing: "0.1em", marginBottom: 12 }}>SYS_STATUS</div>
                {[
                  ["MODELS", modelsOk ? "LOADED" : "LOADING", modelsOk],
                  ["STREAM", status === S.CONNECTED ? ip : "OFFLINE", status === S.CONNECTED],
                  ["MATCHER", matcherRef.current ? `${uniqueNames.length} IDs` : "EMPTY", !!matcherRef.current],
                  ["COOLDOWN", `${UNLOCK_COOLDOWN / 1000}s`, true],
                  ["DETECTIONS", String(detections.length), detections.length > 0],
                ].map(([k, v, ok]) => (
                  <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid #0d0d0d" }}>
                    <span style={{ fontSize: 10, color: "#333" }}>{k}</span>
                    <span style={{ fontSize: 10, color: ok ? "#4ade80" : "#555", fontWeight: 700 }}>{v}</span>
                  </div>
                ))}
              </div>

              {/* live detections */}
              <div style={{ padding: "14px 16px", borderBottom: "1px solid #111" }}>
                <div style={{ fontSize: 10, color: "#333", letterSpacing: "0.1em", marginBottom: 10 }}>LIVE_FEED</div>
                {detections.length === 0 ? (
                  <span style={{ fontSize: 11, color: "#222" }}>NO FACES</span>
                ) : detections.map((d, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <GlowDot color={d.known ? "#4ade80" : "#f87171"} pulse />
                    <span style={{ fontSize: 11, color: d.known ? "#4ade80" : "#f87171", letterSpacing: "0.06em" }}>
                      {d.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* enrolled */}
              <div style={{ padding: "14px 16px", flex: 1, overflowY: "auto" }}>
                <div style={{ fontSize: 10, color: "#333", letterSpacing: "0.1em", marginBottom: 10 }}>ENROLLED</div>
                {uniqueNames.length === 0 ? (
                  <span style={{ fontSize: 11, color: "#222" }}>NONE</span>
                ) : uniqueNames.map(name => (
                  <div key={name} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
                    <span style={{ width: 6, height: 6, borderRadius: 1, background: "#166534", flexShrink: 0 }} />
                    <span style={{ fontSize: 11, color: "#888" }}>{name}</span>
                  </div>
                ))}
              </div>

              {/* mini log */}
              <div style={{ padding: "10px 16px", borderTop: "1px solid #111", maxHeight: 120, overflowY: "auto" }}>
                <div style={{ fontSize: 10, color: "#333", letterSpacing: "0.1em", marginBottom: 6 }}>RECENT</div>
                {logs.slice(-6).map((l, i) => <LogLine key={i} line={l} />)}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
