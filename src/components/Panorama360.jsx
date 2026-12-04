import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { dragView, initialView, zoomView } from "../lib/panoramaView";
import "./Panorama360.css";

// Visor de fotos 360° (panorámicas equirectangulares): la foto se proyecta por dentro de una esfera y se puede «mirar alrededor»
// arrastrando con el mouse o el dedo, con la rueda o pellizcando para acercar, y con las flechas del teclado. No es un recorrido 3D del
// plano (eso es Construcción): es una sola foto 360° por espacio.
//
// Auditoría 235: antes usaba three.js + drei (~900 kB sin comprimir) solo para esto. Ahora es un sombreador de WebGL de unas pocas líneas
// —cada punto del visor calcula qué punto de la foto le toca— y el módulo pesa unos pocos kB. La matemática de la vista vive (y se
// prueba) en `lib/panoramaView.js`.

const MAX_TEXTURE_WIDTH = 4096; // más ancho que esto no se nota en un visor de ~1000 px y pesa mucho en teléfonos

const VERTEX = `attribute vec2 a_pos;
varying vec2 v_pos;
void main() { v_pos = a_pos; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FRAGMENT = `precision highp float;
varying vec2 v_pos;
uniform sampler2D u_photo;
uniform vec3 u_view; // giro, cabeceo, tan(campo de visión / 2)
uniform float u_aspect;
const float PI = 3.14159265359;
void main() {
  vec3 d = vec3(v_pos.x * u_aspect * u_view.z, v_pos.y * u_view.z, -1.0);
  float cp = cos(u_view.y), sp = sin(u_view.y);
  d = vec3(d.x, d.y * cp - d.z * sp, d.y * sp + d.z * cp);
  float cy = cos(u_view.x), sy = sin(u_view.x);
  d = vec3(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);
  vec2 uv = vec2(atan(d.x, -d.z) / (2.0 * PI) + 0.5, atan(d.y, length(d.xz)) / PI + 0.5);
  gl_FragColor = vec4(texture2D(u_photo, uv).rgb, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || "shader");
  return shader;
}

// Mismo origen o con CORS: sin `crossOrigin` el navegador no deja usar la imagen como textura.
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("load"));
    img.src = src;
  });
}

// Reduce la foto si es más grande de lo que la tarjeta gráfica acepta (o de lo que vale la pena).
function fitTexture(img, maxSize) {
  const limit = Math.min(MAX_TEXTURE_WIDTH, maxSize);
  if (img.naturalWidth <= limit && img.naturalHeight <= limit) return img;
  const scale = limit / Math.max(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Prepara WebGL en el canvas y devuelve cómo dibujar y soltar los recursos; lanza si el navegador no tiene WebGL.
function createRenderer(canvas) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("webgl");
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("link");
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "a_pos");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  const uView = gl.getUniformLocation(program, "u_view");
  const uAspect = gl.getUniformLocation(program, "u_aspect");
  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);

  return {
    maxSize,
    setPhoto(source) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      // Sin mipmaps ni repetición: sirve para fotos de cualquier tamaño (WebGL 1) y evita una raya en la costura de la foto.
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    },
    draw(view) {
      const { width, height } = canvas;
      gl.viewport(0, 0, width, height);
      gl.uniform3f(uView, view.yaw, view.pitch, Math.tan((view.fov * Math.PI) / 360));
      gl.uniform1f(uAspect, width / Math.max(1, height));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

const KEY_STEP = 40; // píxeles «virtuales» por pulsación de flecha

export default function Panorama360({ images, onClose }) {
  const { t } = useTranslation();
  const list = (images || []).filter(Boolean);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState("loading"); // loading | ready | error | nowebgl
  const canvasRef = useRef(null);
  const viewRef = useRef(initialView());
  const requestDraw = useRef(() => {});
  const photoSrc = list[index];

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Un renderizador por foto elegida: la vista (hacia dónde se mira) se reinicia al cambiar de espacio.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !photoSrc) return undefined;
    let cancelled = false;
    let renderer;
    let frame = 0;
    setStatus("loading");
    viewRef.current = initialView();

    const paint = () => {
      frame = 0;
      if (renderer && !cancelled) renderer.draw(viewRef.current);
    };
    requestDraw.current = () => {
      if (!frame && renderer) frame = requestAnimationFrame(paint);
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      requestDraw.current();
    };
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    const onLost = (e) => {
      e.preventDefault();
      if (!cancelled) setStatus("error");
    };
    canvas.addEventListener("webglcontextlost", onLost);

    (async () => {
      try {
        renderer = createRenderer(canvas);
      } catch {
        if (!cancelled) setStatus("nowebgl");
        return;
      }
      try {
        const img = await loadImage(photoSrc);
        if (cancelled) return;
        renderer.setPhoto(fitTexture(img, renderer.maxSize));
        resize();
        renderer.draw(viewRef.current);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      requestDraw.current = () => {};
      renderer?.dispose();
    };
  }, [photoSrc]);

  // Arrastre con uno o dos punteros (dos = pellizco para acercar).
  const pointers = useRef(new Map());
  const pinch = useRef(0);
  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onPointerMove = (e) => {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, now);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current > 0 && distance > 0) viewRef.current = zoomView(viewRef.current, pinch.current / distance);
      pinch.current = distance;
    } else {
      viewRef.current = dragView(viewRef.current, now.x - last.x, now.y - last.y, e.currentTarget.clientHeight);
    }
    requestDraw.current();
  };
  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    pinch.current = 0;
  };

  // La rueda se registra a mano: React la deja «pasiva» y no podría evitar que la página se desplace.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      viewRef.current = zoomView(viewRef.current, e.deltaY > 0 ? 1.08 : 1 / 1.08);
      requestDraw.current();
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  const onKeyDown = (e) => {
    const height = e.currentTarget.clientHeight;
    // Las flechas dicen hacia dónde se MIRA; `dragView` mueve la foto como el dedo (al revés), por eso los signos van invertidos.
    const moves = { ArrowLeft: [KEY_STEP, 0], ArrowRight: [-KEY_STEP, 0], ArrowUp: [0, KEY_STEP], ArrowDown: [0, -KEY_STEP] };
    if (moves[e.key]) {
      e.preventDefault();
      viewRef.current = dragView(viewRef.current, moves[e.key][0], moves[e.key][1], height);
    } else if (e.key === "+" || e.key === "=") viewRef.current = zoomView(viewRef.current, 1 / 1.15);
    else if (e.key === "-") viewRef.current = zoomView(viewRef.current, 1.15);
    else return;
    requestDraw.current();
  };

  if (list.length === 0) return null;

  return (
    <div className="panorama-modal" role="dialog" aria-modal="true" aria-label={t("panorama360.title")}>
      <div className="panorama-modal__backdrop" onClick={onClose} aria-hidden="true" />
      <div className="panorama-modal__box">
        <div className="panorama-modal__head">
          <h2>{t("panorama360.title")}</h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            {t("common.close")}
          </button>
        </div>
        <p className="panorama-modal__hint">{t("panorama360.dragHint")}</p>
        <div className="panorama-modal__canvas" data-status={status}>
          <canvas
            ref={canvasRef}
            className="panorama-modal__gl"
            tabIndex={0}
            aria-label={t("panorama360.viewerLabel")}
            data-testid="panorama-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
          />
          {status === "loading" && <p className="panorama-modal__status">{t("panorama360.loading")}</p>}
          {status === "error" && <p className="panorama-modal__status" role="alert">{t("panorama360.loadError")}</p>}
          {status === "nowebgl" && (
            <div className="panorama-modal__fallback">
              <p role="alert">{t("panorama360.noWebgl")}</p>
              <img src={photoSrc} alt={t("panorama360.flatAlt")} />
            </div>
          )}
        </div>
        {list.length > 1 && (
          <div className="panorama-modal__thumbs" role="listbox" aria-label={t("panorama360.choose")}>
            {list.map((src, i) => (
              <button
                key={src + i}
                type="button"
                role="option"
                aria-selected={i === index}
                className={`panorama-modal__thumb ${i === index ? "panorama-modal__thumb--active" : ""}`}
                onClick={() => setIndex(i)}
              >
                <img src={src} alt={`360° ${i + 1}`} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
