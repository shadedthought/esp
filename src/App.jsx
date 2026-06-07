import * as faceapi from '@vladmandic/face-api';
import { useEffect, useRef, useState } from "react";

export default function App() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const matcherRef = useRef(null);

  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    init();
  }, []);

  let last = Date.now()
  const unlock = async () => {
    if ((Date.now() - last) > 3000) {
      const img = document.getElementById("cam");
      img.src = "";

      img.offsetWidth

      const res = await fetch("http://192.168.31.146/buzz");
      const json = await res.json();

      img.src = "http://192.168.31.146/stream";
      last = Date.now()
    }
  }

  async function init() {
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
      faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
      faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    ]);

    matcherRef.current = createMatcher();

    // const stream = await navigator.mediaDevices.getUserMedia({
    //   video: true,
    //   audio: false,
    // });
    //
    // console.log(stream)
    // videoRef.current.srcObject = stream;

    // videoRef.current.addEventListener("play", startRecognition);

    setLoaded(true);
  }

  function createMatcher() {
    const stored = JSON.parse(
      localStorage.getItem("faces") || "[]"
    );

    if (!stored.length) return null;

    const grouped = {};

    stored.forEach((face) => {
      if (!grouped[face.name]) {
        grouped[face.name] = [];
      }

      grouped[face.name].push(
        new Float32Array(face.descriptor)
      );
    });

    const labeled = Object.entries(grouped).map(
      ([name, descriptors]) =>
        new faceapi.LabeledFaceDescriptors(
          name,
          descriptors
        )
    );

    return new faceapi.FaceMatcher(labeled, 0.6);
  }

  async function captureFace() {
    const name = prompt("Enter person's name");

    if (!name) return;

    const detection = await faceapi
      .detectSingleFace(
        videoRef.current,
        new faceapi.TinyFaceDetectorOptions()
      )
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!detection) {
      alert("No face found");
      return;
    }

    const faces = JSON.parse(
      localStorage.getItem("faces") || "[]"
    );

    faces.push({
      name,
      descriptor: Array.from(
        detection.descriptor
      ),
    });

    localStorage.setItem(
      "faces",
      JSON.stringify(faces)
    );

    matcherRef.current = createMatcher();

    alert(`${name} saved successfully`);
  }

  function clearFaces() {
    localStorage.removeItem("faces");
    matcherRef.current = null;
    alert("All faces deleted");
  }

  function startRecognition() {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    const displaySize = {
      width: video.videoWidth * 2,
      height: video.videoHeight * 2,
    };

    canvas.width = displaySize.width;
    canvas.height = displaySize.height;

    faceapi.matchDimensions(
      canvas,
      displaySize
    );

    setInterval(async () => {
      const detections = await faceapi
        .detectAllFaces(
          video,
          new faceapi.TinyFaceDetectorOptions()
        )
        .withFaceLandmarks()
        .withFaceDescriptors();

      const resized =
        faceapi.resizeResults(
          detections,
          displaySize
        );

      const ctx = canvas.getContext("2d");

      ctx.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
      );

      resized.forEach((face) => {
        const box = face.detection.box;

        let label = "Unknown";

        if (matcherRef.current) {
          const result =
            matcherRef.current.findBestMatch(
              face.descriptor
            );

          label = result.label;
        }

        ctx.strokeStyle = "#00ff00";
        ctx.lineWidth = 2;

        ctx.strokeRect(
          box.x,
          box.y,
          box.width,
          box.height
        );

        ctx.fillStyle = "#00ff00";
        ctx.font = "18px Arial";

        ctx.fillText(
          label,
          box.x,
          box.y - 10
        );

        unlock()
      });
    }, 200);
  }

  useEffect(() => {
    const img = document.getElementById("cam");
    const canvas = document.getElementById("canvas");
    const ctx = canvas.getContext("2d");

    const video = document.getElementById("video");

    function render() {
      if (img.complete && img.naturalWidth > 0) {
        ctx.drawImage(
          img,
          0,
          0,
          canvas.width,
          canvas.height
        );
      }

      requestAnimationFrame(render);
    }


    img.onload = () => {
      render();

      setTimeout(() => {
        const stream = canvas.captureStream(30);

        console.log(stream.getTracks());

        video.srcObject = stream;

        videoRef.current.addEventListener("playing", startRecognition);
        video.play().catch(console.error);
      }, 1000);
    };

  }, [])

  return (
    <div
      style={{
        padding: 20,
        fontFamily: "Arial",
      }}
    >
      <img
        src="http://192.168.31.146/stream"
        style={{ visibility: "hidden", position: "fixed" }}
        alt="ESP32 Camera"
        width={640}
        height={480}
        crossOrigin='anonymous'
        id="cam"
      />
      <canvas style={{ visibility: "hidden", position: "fixed" }} id="canvas" width="320" height="240"></canvas>

      <h2>Face Recognition Demo</h2>

      <div style={{ marginBottom: 20 }}>
        <button
          onClick={captureFace}
          disabled={!loaded}
        >
          Capture Face
        </button>

        <button
          onClick={clearFaces}
          style={{ marginLeft: 10 }}
        >
          Clear Faces
        </button>
      </div>

      <div
        style={{
          position: "relative",
          width: 640,
          height: 480,
        }}
      >
        <video
          ref={videoRef}
          id="video"
          autoPlay
          muted
          playsInline
          width={640}
          height={480}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
          }}
        />

        <canvas
          ref={canvasRef}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
          }}
        />
      </div>
    </div>
  );
}
