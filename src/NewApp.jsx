import * as faceapi from "@vladmandic/face-api";
import { useEffect, useRef, useState, useCallback } from "react";

const DEFAULT_IP = "192.168.31.146";

const STATUS = {
  IDLE: "idle",
  CONNECTING: "connecting",
  CONNECTED: "connected",
  ERROR: "error",
  LOADING_MODELS: "loading_models",
};

function Badge({ color, children }) {
  const colors = {
    green: { bg: "#0d2e1a", text: "#4ade80", border: "#166534" },
    red: { bg: "#2e0d0d", text: "#f87171", border: "#991b1b" },
    yellow: { bg: "#2e260d", text: "#fbbf24", border: "#92400e" },
    blue: { bg: "#0d1a2e", text: "#60a5fa", border: "#1e3a8a" },
    gray: { bg: "#1a1a1a", text: "#9ca3af", border: "#374151" },
  };
  const c = colors[color] || colors.gray;
  return (
    <span
      style={{
        background: c.bg,
        color: c.text,
        border: `1px solid ${c.border}`,
        borderRadius: 6,
        padding: "2px 10px",
        fontSize: 12,
        fontWeight: 600,
        letterSpacing: "0.04em",
        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
      }}
    >
      {children}
    </span>
  );
}

function StatusBar({ status, faceCount }) {
  const map = {
    [STATUS.IDLE]: { label: "OFFLINE", color: "gray" },
    [STATUS.CONNECTING]: { label: "CONNECTING…", color: "yellow" },
    [STATUS.CONNECTED]: { label: "LIVE", color: "green" },
    [STATUS.ERROR]: { label: "ERROR", color: "red" },
    [STATUS.LOADING_MODELS]: { label: "LOADING MODELS", color: "yellow" },
  };
  const { label, color } = map[status] || map[STATUS.IDLE];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 16px",
        background: "#0d0d0d",
        borderBottom: "1px solid #222",
        fontSize: 12,
        fontFamily: "'JetBrains Mono', monospace",
        color: "#555",
      }}
    >
      <Badge color={color}>{label}</Badge>
      <span>Registered faces: <b style={{ color: "#ccc" }}>{faceCount}</b></span>
      {status === STATUS.CONNECTED && (
        <span style={{ marginLeft: "auto", color: "#4ade80", animation: "pulse 2s infinite" }}>
          ● STREAMING
        </span>
      )}
    </div>
  );
}

function IPConfigPanel({ ip, onConnect, connecting }) {
  const [input, setInput] = useState(ip);
  return (
    <div
      style={{
        padding: "20px 24px",
        background: "#111",
        borderBottom: "1px solid #222",
        display: "flex",
        alignItems: "center",
        gap: 12,
        flexWrap: "wrap",
      }}
    >
      <label style={{ fontSize: 13, color: "#666", fontFamily: "monospace", whiteSpace: "nowrap" }}>
        ESP32 IP
      </label>
      <div style={{ display: "flex", gap: 8, flex: 1, minWidth: 240 }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. 192.168.1.100"
          style={{
            flex: 1,
            background: "#1a1a1a",
            border: "1px solid #333",
            borderRadius: 8,
            padding: "8px 14px",
            color: "#e5e5e5",
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 14,
            outline: "none",
          }}
          onKeyDown={(e) => e.key === "Enter" && onConnect(input)}
        />
        <button
          onClick={() => onConnect(input)}
          disabled={connecting || !input}
          style={{
            background: connecting ? "#1a1a1a" : "#166534",
            border: "1px solid " + (connecting ? "#333" : "#166534"),
            borderRadius: 8,
            padding: "8px 20px",
            color: connecting ? "#555" : "#4ade80",
            fontWeight: 600,
            fontSize: 13,
            cursor: connecting ? "not-allowed" : "pointer",
            whiteSpace: "nowrap",
            transition: "all 0.2s",
          }}
        >
          {connecting ? "Connecting…" : "Connect"}
        </button>
      </div>
    </div>
  );
}

function FaceList({ faces, onDelete }) {
  const grouped = faces.reduce((acc, f) => {
    acc[f.name] = (acc[f.name] || 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      <p style={{ fontSize: 12, color: "#555", marginBottom: 10, fontFamily: "monospace" }}>
        REGISTERED IDENTITIES
      </p>
      {Object.keys(grouped).length === 0 ? (
        <p style={{ color: "#444", fontSize: 13 }}>No faces registered yet.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {Object.entries(grouped).map(([name, count]) => (
            <div
              key={name}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "8px 12px",
                background: "#161616",
                borderRadius: 8,
                border: "1px solid #222",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    background: "#1a2e1a",
                    border: "1px solid #166534",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#4ade80",
                    fontWeight: 700,
                    fontSize: 12,
                  }}
                >
                  {name[0].toUpperCase()}
                </div>
                <span style={{ color: "#e5e5e5", fontSize: 14 }}>{name}</span>
                <Badge color="green">{count} sample{count > 1 ? "s" : ""}</Badge>
              </div>
              <button
                onClick={() => onDelete(name)}
                style={{
                  background: "transparent",
                  border: "1px solid #991b1b",
                  borderRadius: 6,
                  color: "#f87171",
                  padding: "3px 10px",
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Toast({ message, type, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3000);
    return () => clearTimeout(t);
  }, [message]);

  const color = type === "error" ? "#f87171" : type === "warn" ? "#fbbf24" : "#4ade80";
  return (
    <div
      style={{
        position: "fixed",
        bottom: 28,
        left: "50%",
        transform: "translateX(-50%)",
        background: "#1a1a1a",
        border: `1px solid ${color}`,
        borderRadius: 10,
        padding: "12px 22px",
        color,
        fontFamily: "monospace",
        fontSize: 14,
        zIndex: 100,
        boxShadow: "0 8px 32px rgba(0,0,0,0.6)",
        animation: "fadeIn 0.2s ease",
      }}
    >
      {message}
    </div>
  );
}

export default function App() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const overlayRef = useRef(null);
  const matcherRef = useRef(null);
  const lastUnlockRef = useRef(0);
  const intervalRef = useRef(null);

  const [ip, setIp] = useState(DEFAULT_IP);
  const [status, setStatus] = useState(STATUS.IDLE);
  const [faces, setFaces] = useState([]);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [toast, setToast] = useState(null);
  const [detections, setDetections] = useState([]);
  const [unlockCooldown, setUnlockCooldown] = useState(false);
  const [tab, setTab] = useState("camera");

  const streamUrl = `http://${ip}/stream`;
  const buzzUrl = `http://${ip}/buzz`;

  const notify = (message, type = "success") => setToast({ message, type });

  useEffect(() => {
    loadFacesFromStorage();
    loadModels();
  }, []);

  function loadFacesFromStorage() {
    const stored = JSON.parse(localStorage.getItem("faces") || "[]");
    setFaces(stored);
    rebuildMatcher(stored);
  }

  async function loadModels() {
    setStatus(STATUS.LOADING_MODELS);
    try {
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
        faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
        faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
      ]);
      setModelsLoaded(true);
      setStatus(STATUS.IDLE);
    } catch {
      setStatus(STATUS.ERROR);
      notify("Failed to load face detection models", "error");
    }
  }

  function rebuildMatcher(faceList) {
    if (!faceList.length) { matcherRef.current = null; return; }
    const grouped = {};
    faceList.forEach((f) => {
      if (!grouped[f.name]) grouped[f.name] = [];
      grouped[f.name].push(new Float32Array(f.descriptor));
    });
    const labeled = Object.entries(grouped).map(
      ([name, descriptors]) => new faceapi.LabeledFaceDescriptors(name, descriptors)
    );
    matcherRef.current = new faceapi.FaceMatcher(labeled, 0.6);
  }

  const handleConnect = useCallback(
    (newIp) => {
      if (!modelsLoaded) { notify("Models still loading…", "warn"); return; }
      setIp(newIp);
      setStatus(STATUS.CONNECTING);

      const img = document.getElementById("esp-img");
      const canvas = document.getElementById("esp-canvas");
      const ctx = canvas.getContext("2d");

      img.src = "";
      img.crossOrigin = "anonymous";
      img.src = `http://${newIp}/stream`;

      img.onerror = () => {
        setStatus(STATUS.ERROR);
        notify(`Could not connect to ${newIp}`, "error");
      };

      img.onload = () => {
        setStatus(STATUS.CONNECTED);

        function render() {
          if (img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          }
          requestAnimationFrame(render);
        }
        render();

        setTimeout(() => {
          const stream = canvas.captureStream(30);
          videoRef.current.srcObject = stream;
          videoRef.current.addEventListener("playing", startRecognition, { once: true });
          videoRef.current.play().catch(() => { });
        }, 1000);
      };
    },
    [modelsLoaded]
  );

  async function startRecognition() {
    if (intervalRef.current) clearInterval(intervalRef.current);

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

      const resized = faceapi.resizeResults(dets, {
        width: overlay.width,
        height: overlay.height,
      });

      const ctx = overlay.getContext("2d");
      ctx.clearRect(0, 0, overlay.width, overlay.height);

      const labeled = resized.map((face) => {
        const box = face.detection.box;
        let label = "Unknown";
        let known = false;

        if (matcherRef.current) {
          const result = matcherRef.current.findBestMatch(face.descriptor);
          if (result.label !== "unknown") { label = result.label; known = true; }
        }

        const color = known ? "#4ade80" : "#f87171";
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.strokeRect(box.x, box.y, box.width, box.height);

        ctx.fillStyle = known ? "rgba(74,222,128,0.15)" : "rgba(248,113,113,0.1)";
        ctx.fillRect(box.x, box.y, box.width, box.height);

        const tagH = 22;
        ctx.fillStyle = color;
        ctx.fillRect(box.x - 1, box.y - tagH - 2, Math.max(box.width + 2, label.length * 9 + 12), tagH);
        ctx.fillStyle = "#000";
        ctx.font = "bold 13px 'JetBrains Mono', monospace";
        ctx.fillText(label, box.x + 6, box.y - 7);

        if (known) tryUnlock();
        return { label, known };
      });

      setDetections(labeled);
    }, 200);
  }

  async function tryUnlock() {
    const now = Date.now();
    if (now - lastUnlockRef.current < 3000) return;
    lastUnlockRef.current = now;
    setUnlockCooldown(true);
    setTimeout(() => setUnlockCooldown(false), 3000);
    try {
      const img = document.getElementById("esp-img");
      const src = img.src;
      img.src = "";
      img.offsetWidth;
      await fetch(buzzUrl);
      img.src = src;
    } catch { }
  }

  async function captureFace() {
    if (!videoRef.current) { notify("Camera not started", "warn"); return; }
    const name = prompt("Enter person's name:");
    if (!name?.trim()) return;

    setCapturing(true);
    try {
      const detection = await faceapi
        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceDescriptor();

      if (!detection) { notify("No face detected in frame", "warn"); return; }

      const newFaces = [...faces, { name: name.trim(), descriptor: Array.from(detection.descriptor) }];
      localStorage.setItem("faces", JSON.stringify(newFaces));
      setFaces(newFaces);
      rebuildMatcher(newFaces);
      notify(`✓ ${name} registered successfully`);
    } catch {
      notify("Capture failed", "error");
    } finally {
      setCapturing(false);
    }
  }

  function deleteFace(name) {
    if (!confirm(`Remove all samples for "${name}"?`)) return;
    const updated = faces.filter((f) => f.name !== name);
    localStorage.setItem("faces", JSON.stringify(updated));
    setFaces(updated);
    rebuildMatcher(updated);
    notify(`${name} removed`);
  }

  function clearAll() {
    if (!confirm("Delete all registered faces?")) return;
    localStorage.removeItem("faces");
    setFaces([]);
    matcherRef.current = null;
    notify("All faces cleared");
  }

  const uniqueNames = [...new Set(faces.map((f) => f.name))];

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #0a0a0a; color: #e5e5e5; font-family: 'JetBrains Mono', monospace; }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes fadeIn { from{opacity:0;transform:translateX(-50%) translateY(10px)} to{opacity:1;transform:translateX(-50%) translateY(0)} }
        button:hover { opacity: 0.85; }
        input:focus { border-color: #4ade80 !important; outline: none; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #111; }
        ::-webkit-scrollbar-thumb { background: #333; border-radius: 2px; }
      `}</style>

      <div style={{ minHeight: "100vh", background: "#0a0a0a", display: "flex", flexDirection: "column" }}>

        {/* Header */}
        <header style={{
          padding: "14px 24px",
          background: "#0d0d0d",
          borderBottom: "1px solid #1a1a1a",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: "#166534", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2" strokeLinecap="round">
                <circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
                <path d="M20 8l2-2m-2 0l2 2M17 5l-1-1m1 0l-1 1" />
              </svg>
            </div>
            <div>
              <h1 style={{ fontSize: 16, fontWeight: 700, color: "#e5e5e5", letterSpacing: "0.02em" }}>FaceGuard</h1>
              <p style={{ fontSize: 11, color: "#555" }}>ESP32-CAM Face Recognition</p>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Badge color={uniqueNames.length > 0 ? "green" : "gray"}>{uniqueNames.length} identit{uniqueNames.length === 1 ? "y" : "ies"}</Badge>
            {status === STATUS.CONNECTED && detections.length > 0 && (
              <Badge color={detections.some(d => d.known) ? "green" : "red"}>
                {detections.some(d => d.known) ? "✓ RECOGNIZED" : "⚠ UNKNOWN"}
              </Badge>
            )}
          </div>
        </header>

        <StatusBar status={status} faceCount={faces.length} />
        <IPConfigPanel ip={ip} onConnect={handleConnect} connecting={status === STATUS.CONNECTING} />

        {/* Tabs */}
        <div style={{ display: "flex", borderBottom: "1px solid #1a1a1a", background: "#0d0d0d" }}>
          {["camera", "identities"].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                padding: "12px 24px",
                background: "transparent",
                border: "none",
                borderBottom: tab === t ? "2px solid #4ade80" : "2px solid transparent",
                color: tab === t ? "#4ade80" : "#555",
                fontSize: 13,
                fontWeight: tab === t ? 700 : 400,
                cursor: "pointer",
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                fontFamily: "monospace",
                transition: "all 0.15s",
              }}
            >
              {t === "camera" ? "📷 Camera" : `👤 Identities (${uniqueNames.length})`}
            </button>
          ))}
        </div>

        {/* Main content */}
        <main style={{ flex: 1, padding: 24, display: tab === "camera" ? "flex" : "block", gap: 24, flexWrap: "wrap" }}>

          {tab === "camera" && (
            <>
              {/* Video feed */}
              <div style={{ flex: "1 1 600px", minWidth: 300 }}>
                <div style={{
                  background: "#111",
                  borderRadius: 12,
                  border: "1px solid #222",
                  overflow: "hidden",
                  position: "relative",
                }}>
                  <div style={{ position: "relative", width: "100%", paddingBottom: "75%", background: "#0a0a0a" }}>
                    <video
                      ref={videoRef}
                      id="video"
                      autoPlay muted playsInline
                      style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    <canvas
                      ref={overlayRef}
                      style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none" }}
                    />
                    {status !== STATUS.CONNECTED && (
                      <div style={{
                        position: "absolute", inset: 0, display: "flex", flexDirection: "column",
                        alignItems: "center", justifyContent: "center", background: "#0a0a0a",
                        gap: 12,
                      }}>
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="1.5">
                          <path d="M23 7l-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                        </svg>
                        <p style={{ color: "#444", fontSize: 13 }}>
                          {status === STATUS.LOADING_MODELS ? "Loading face detection models…" : "Connect to ESP32-CAM to start stream"}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Detection bar */}
                  {status === STATUS.CONNECTED && (
                    <div style={{ padding: "10px 16px", background: "#0d0d0d", borderTop: "1px solid #1a1a1a", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, color: "#555" }}>Detected: <b style={{ color: "#ccc" }}>{detections.length}</b> face{detections.length !== 1 ? "s" : ""}</span>
                      {detections.map((d, i) => (
                        <Badge key={i} color={d.known ? "green" : "red"}>{d.label}</Badge>
                      ))}
                      {unlockCooldown && <Badge color="blue">🔓 Unlocked</Badge>}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    onClick={captureFace}
                    disabled={capturing || status !== STATUS.CONNECTED}
                    style={{
                      padding: "10px 20px",
                      background: capturing || status !== STATUS.CONNECTED ? "#1a1a1a" : "#166534",
                      border: "1px solid " + (capturing || status !== STATUS.CONNECTED ? "#333" : "#166534"),
                      borderRadius: 8,
                      color: capturing || status !== STATUS.CONNECTED ? "#555" : "#4ade80",
                      fontFamily: "monospace",
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: capturing || status !== STATUS.CONNECTED ? "not-allowed" : "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    {capturing ? "Capturing…" : "➕ Register Face"}
                  </button>
                  <button
                    onClick={clearAll}
                    disabled={faces.length === 0}
                    style={{
                      padding: "10px 20px",
                      background: "transparent",
                      border: "1px solid " + (faces.length === 0 ? "#222" : "#991b1b"),
                      borderRadius: 8,
                      color: faces.length === 0 ? "#333" : "#f87171",
                      fontFamily: "monospace",
                      fontSize: 13,
                      cursor: faces.length === 0 ? "not-allowed" : "pointer",
                    }}
                  >
                    🗑 Clear All
                  </button>
                  <button
                    onClick={tryUnlock}
                    disabled={status !== STATUS.CONNECTED || unlockCooldown}
                    style={{
                      padding: "10px 20px",
                      background: "transparent",
                      border: "1px solid " + (status !== STATUS.CONNECTED || unlockCooldown ? "#222" : "#1e3a8a"),
                      borderRadius: 8,
                      color: status !== STATUS.CONNECTED || unlockCooldown ? "#333" : "#60a5fa",
                      fontFamily: "monospace",
                      fontSize: 13,
                      cursor: status !== STATUS.CONNECTED || unlockCooldown ? "not-allowed" : "pointer",
                    }}
                  >
                    🔓 Manual Buzz
                  </button>
                </div>
              </div>

              {/* Side panel */}
              <div style={{ flex: "0 1 280px", minWidth: 240 }}>
                <div style={{
                  background: "#111",
                  borderRadius: 12,
                  border: "1px solid #1a1a1a",
                  padding: 20,
                  marginBottom: 16,
                }}>
                  <p style={{ fontSize: 11, color: "#555", marginBottom: 16, letterSpacing: "0.05em" }}>SYSTEM STATUS</p>
                  {[
                    { label: "Models", value: modelsLoaded ? "Loaded" : "Loading…", ok: modelsLoaded },
                    { label: "Camera", value: status === STATUS.CONNECTED ? `${ip}` : "Disconnected", ok: status === STATUS.CONNECTED },
                    { label: "Matcher", value: matcherRef.current ? `${uniqueNames.length} IDs` : "No faces", ok: !!matcherRef.current },
                    { label: "Auto-unlock", value: "3s cooldown", ok: true },
                  ].map(({ label, value, ok }) => (
                    <div key={label} style={{
                      display: "flex", justifyContent: "space-between", alignItems: "center",
                      padding: "8px 0", borderBottom: "1px solid #1a1a1a",
                    }}>
                      <span style={{ fontSize: 13, color: "#666" }}>{label}</span>
                      <span style={{ fontSize: 12, color: ok ? "#4ade80" : "#f87171", fontWeight: 600 }}>{value}</span>
                    </div>
                  ))}
                </div>

                <div style={{ background: "#111", borderRadius: 12, border: "1px solid #1a1a1a", padding: 20 }}>
                  <p style={{ fontSize: 11, color: "#555", marginBottom: 12, letterSpacing: "0.05em" }}>QUICK IDENTITIES</p>
                  {uniqueNames.length === 0 ? (
                    <p style={{ color: "#444", fontSize: 13 }}>None registered</p>
                  ) : (
                    uniqueNames.slice(0, 5).map((name) => (
                      <div key={name} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                        <div style={{
                          width: 24, height: 24, borderRadius: "50%",
                          background: "#1a2e1a", border: "1px solid #166534",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          color: "#4ade80", fontSize: 10, fontWeight: 700,
                        }}>
                          {name[0].toUpperCase()}
                        </div>
                        <span style={{ fontSize: 13, color: "#ccc" }}>{name}</span>
                      </div>
                    ))
                  )}
                  {uniqueNames.length > 5 && (
                    <button onClick={() => setTab("identities")} style={{
                      background: "transparent", border: "none", color: "#4ade80",
                      fontSize: 12, cursor: "pointer", padding: 0, marginTop: 4,
                    }}>
                      +{uniqueNames.length - 5} more →
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === "identities" && (
            <div style={{ maxWidth: 600 }}>
              <div style={{ marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <h2 style={{ fontSize: 16, color: "#e5e5e5" }}>Registered Identities</h2>
                <button
                  onClick={clearAll}
                  disabled={faces.length === 0}
                  style={{
                    padding: "6px 14px", background: "transparent",
                    border: "1px solid " + (faces.length === 0 ? "#222" : "#991b1b"),
                    borderRadius: 6, color: faces.length === 0 ? "#333" : "#f87171",
                    fontSize: 12, fontFamily: "monospace", cursor: faces.length === 0 ? "not-allowed" : "pointer",
                  }}
                >
                  Clear All
                </button>
              </div>
              <FaceList faces={faces} onDelete={deleteFace} />
            </div>
          )}
        </main>
      </div>

      {/* Hidden elements for stream capture */}
      <img id="esp-img" src="" alt="" style={{ visibility: "hidden", position: "fixed", pointerEvents: "none" }} width={640} height={480} crossOrigin="anonymous" />
      <canvas id="esp-canvas" width="640" height="480" style={{ visibility: "hidden", position: "fixed", pointerEvents: "none" }} />

      {/* Hidden video feed (processed via canvas) */}
      <canvas ref={canvasRef} style={{ display: "none" }} />

      {toast && (
        <Toast message={toast.message} type={toast.type} onDone={() => setToast(null)} />
      )}
    </>
  );
}
