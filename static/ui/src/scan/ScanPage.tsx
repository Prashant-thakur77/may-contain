// Packet check: hold a packet up to the phone and see whether its printed CONTAINS line is still
// true for the recipe as it will be. Everything runs in the browser; nothing leaves the device unless
// the user taps Report (and only includes the photo when they tick "Save photo").
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { GtinLookup } from '@shared/types';
import { ScanApiContext } from './api';
import { loadZxing } from './barcode';
import { laplacianVariance, SteadyCounter, toGray, trackShift, unionBoxes, unmapBox, type Box, type Gray } from './frame';
import { normalizeGtin } from './gtin';
import { warmOcr } from './ocr';
import { buildOverlay, Overlay } from './overlay';
import { barcodeFromCanvas, canvasFromFile, ctx2d, imageDataOf, makeCanvas, readPanelImage } from './pipeline';
import { allergenName, computeVerdict, readPanel, type OcrResult, type PacketReading, type Source, type Verdict } from './verdict';
import './scan.css';

export { ScanApiContext, forgeScanApi, type ScanApi } from './api';

type Mode = 'start' | 'camera' | 'photo' | 'paste';
type LookupState = { state: 'idle' | 'loading' | 'done' | 'error'; data: GtinLookup | null; error?: string };

// The guide box, as fractions of the camera stage.
const GUIDE = { x: 0.06, y: 0.12, w: 0.88, h: 0.66 };
const SHARP_THRESHOLD = 40;
const STILL_THRESHOLD = 6;

function names(ids: readonly string[]): string {
  return ids.length ? ids.map((a) => allergenName(a as never)).join(', ') : 'none';
}

/** Tracks an element's CSS size; returns a callback ref to attach and the current size. */
function useElementSize<T extends HTMLElement>(): [(el: T | null) => void, { w: number; h: number }, React.MutableRefObject<T | null>] {
  const [el, setEl] = useState<T | null>(null);
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!el) return;
    const update = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  const setRef = useCallback((node: T | null) => {
    ref.current = node;
    setEl(node);
  }, []);
  return [setRef, size, ref];
}

export default function ScanPage(props: { gtin?: string; job?: string }) {
  const api = useContext(ScanApiContext);
  const [mode, setMode] = useState<Mode>('start');
  const [gtin, setGtin] = useState<string | null>(() => (props.gtin ? normalizeGtin(props.gtin) : null));
  const [gtinFrom, setGtinFrom] = useState<'link' | 'barcode' | null>(props.gtin ? 'link' : null);
  const [lookup, setLookup] = useState<LookupState>({ state: 'idle', data: null });
  const [textOnly, setTextOnly] = useState(false);
  const [labelOnFile, setLabelOnFile] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocr, setOcr] = useState<OcrResult | null>(null);
  const [reading, setReading] = useState<PacketReading | null>(null);
  const [steady, setSteady] = useState(0);
  const [offset, setOffset] = useState({ dx: 0, dy: 0 });
  const [lost, setLost] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [barcodeEngine, setBarcodeEngine] = useState<string | null>(null);
  const [noBarcode, setNoBarcode] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const captureRef = useRef<HTMLCanvasElement | null>(null); // the frame or photo that was read
  const [stageRef, stageSize] = useElementSize<HTMLDivElement>();
  const [photoRef, photoSize] = useElementSize<HTMLImageElement>();

  // --- product lookup -------------------------------------------------------------------------
  useEffect(() => {
    if (!gtin) return;
    let live = true;
    setLookup({ state: 'loading', data: null });
    api
      .lookupGtin(gtin)
      .then((data) => live && setLookup({ state: 'done', data }))
      .catch((e: unknown) => live && setLookup({ state: 'error', data: null, error: (e as Error)?.message ?? String(e) }));
    return () => {
      live = false;
    };
  }, [gtin, api]);

  // --- camera ---------------------------------------------------------------------------------
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);
  useEffect(() => stopCamera, [stopCamera]);

  const resetReading = useCallback(() => {
    setOcr(null);
    setReading(null);
    setOcrError(null);
    setOffset({ dx: 0, dy: 0 });
    setLost(false);
    setSteady(0);
    setLabelOnFile(false);
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);
    setCameraError(null);
    resetReading();
    // lazy-load the readers on this first tap so they are warm when the panel is in view
    void warmOcr().catch((e: Error) => setOcrError(e.message));
    void loadZxing().catch(() => undefined);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('This browser has no camera access here. Upload a photo or paste the text instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        // no aspect constraint: asking for 16:9 makes some browsers crop a portrait camera
        video: { facingMode: 'environment', width: { ideal: 1920 } },
        audio: false,
      });
      streamRef.current = stream;
      setMode('camera');
    } catch (e) {
      const n = (e as DOMException)?.name;
      setCameraError(
        n === 'NotAllowedError' || n === 'SecurityError'
          ? 'Camera access was blocked. Upload a photo or paste the text instead.'
          : 'No camera was found. Upload a photo or paste the text instead.',
      );
    }
  }, [resetReading]);

  useEffect(() => {
    if (mode !== 'camera') return;
    const v = videoRef.current;
    if (v && streamRef.current && v.srcObject !== streamRef.current) {
      v.srcObject = streamRef.current;
      void v.play().catch(() => undefined);
    }
  }, [mode]);

  // Latest state for the camera loop, which runs outside React's render cycle.
  const live = useRef({ gtin, lookup, textOnly, reading, ocr, stageSize });
  live.current = { gtin, lookup, textOnly, reading, ocr, stageSize };

  useEffect(() => {
    if (mode !== 'camera') return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const frame = makeCanvas(2, 2);
    const small = makeCanvas(2, 2);
    const counter = new SteadyCounter(SHARP_THRESHOLD, 3);
    let prevSmall: Gray | null = null;
    let busy = false;
    let refGray: Gray | null = null;
    let refStep = 1;
    let shift = { dx: 0, dy: 0 };
    let lastBarcodeTry = 0;

    const grab = (): boolean => {
      const v = videoRef.current;
      if (!v || v.readyState < 2 || !v.videoWidth) return false;
      if (frame.width !== v.videoWidth || frame.height !== v.videoHeight) {
        frame.width = v.videoWidth;
        frame.height = v.videoHeight;
      }
      ctx2d(frame).drawImage(v, 0, 0);
      return true;
    };

    const guideInFrame = (): Box => {
      const { stageSize: el } = live.current;
      const g = { x: GUIDE.x * el.w, y: GUIDE.y * el.h, w: GUIDE.w * el.w, h: GUIDE.h * el.h };
      return unmapBox(g, { w: frame.width, h: frame.height }, el, 'cover');
    };

    const loop = async () => {
      if (stopped) return;
      let wait = 150;
      try {
        if (!busy && grab()) {
          const s = live.current;
          const needBarcode = !s.gtin && !s.textOnly;
          const waitingLookup = !!s.gtin && !s.textOnly && (s.lookup.state === 'loading' || s.lookup.state === 'idle' || (s.lookup.state === 'done' && !s.lookup.data));
          if (needBarcode) {
            setStatus('Point at the barcode');
            if (performance.now() - lastBarcodeTry > 250) {
              lastBarcodeTry = performance.now();
              busy = true;
              const hit = await barcodeFromCanvas(frame).catch(() => null);
              busy = false;
              if (hit && !stopped) {
                setBarcodeEngine(hit.engine);
                setGtinFrom('barcode');
                setGtin(hit.gtin);
              }
            }
          } else if (waitingLookup) {
            setStatus(s.lookup.state === 'done' ? 'Not a Hartwell product' : 'Looking up the product');
            wait = 250;
          } else if (!s.reading && !s.ocr) {
            // steady-hand check on the guide box
            const g = guideInFrame();
            const k = 480 / Math.max(1, g.w);
            small.width = 480;
            small.height = Math.max(1, Math.round(g.h * k));
            ctx2d(small).drawImage(frame, g.x, g.y, g.w, g.h, 0, 0, small.width, small.height);
            const img = imageDataOf(small);
            const gray = toGray(img.data, img.width, img.height, 2);
            const sharp = laplacianVariance(gray);
            let still = true;
            if (prevSmall && prevSmall.data.length === gray.data.length) {
              let d = 0;
              for (let i = 0; i < gray.data.length; i += 1) d += Math.abs(gray.data[i]! - prevSmall.data[i]!);
              still = d / gray.data.length < STILL_THRESHOLD;
            }
            prevSmall = gray;
            const ready = counter.push(still ? sharp : 0);
            setSteady(counter.count);
            setStatus(counter.count ? `Hold steady (${Math.min(counter.count, 3)}/3)` : 'Fill the box with the ingredient panel');
            if (ready) {
              busy = true;
              counter.reset();
              setStatus('Reading the panel');
              const cap = makeCanvas(frame.width, frame.height);
              ctx2d(cap).drawImage(frame, 0, 0);
              captureRef.current = cap;
              try {
                const { ocr: res, reading: read } = await readPanelImage(cap, g, 'camera', (st, p) => setStatus(`${st} ${Math.round(p * 100)}%`));
                if (stopped) return;
                refStep = Math.max(1, Math.round(cap.width / 320));
                const full = imageDataOf(cap);
                refGray = toGray(full.data, full.width, full.height, refStep);
                shift = { dx: 0, dy: 0 };
                setOcr(res);
                setReading(read);
                setStatus('');
              } catch (e) {
                setOcrError((e as Error).message);
                setStatus('');
              } finally {
                busy = false;
              }
            }
          } else if (s.ocr && refGray) {
            // cheap re-track every 500 ms so the labels stay on the packet
            wait = 500;
            const cur = imageDataOf(frame);
            const curGray = toGray(cur.data, cur.width, cur.height, refStep);
            const words = s.ocr.words;
            const region = unionBoxes(words.map((w) => w.box));
            if (region) {
              const r = { x: region.x / refStep, y: region.y / refStep, w: region.w / refStep, h: region.h / refStep };
              const t = trackShift(refGray, curGray, r, 6, shift);
              if (t.score < 40) {
                shift = { dx: t.dx, dy: t.dy };
                setOffset({ dx: t.dx * refStep, dy: t.dy * refStep });
                setLost(false);
              } else setLost(true);
            }
          }
        }
      } catch (e) {
        busy = false;
        setError((e as Error).message);
      }
      if (!stopped) timer = setTimeout(loop, wait);
    };
    timer = setTimeout(loop, 100);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [mode]);

  // --- photo upload ---------------------------------------------------------------------------
  const onPhoto = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      stopCamera();
      resetReading();
      setError(null);
      setNoBarcode(false);
      setMode('photo');
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      setPhotoUrl(URL.createObjectURL(file));
      try {
        setStatus('Opening the photo');
        const canvas = await canvasFromFile(file);
        captureRef.current = canvas;
        void warmOcr().catch(() => undefined);
        if (!gtin) {
          setStatus('Looking for the barcode');
          const hit = await barcodeFromCanvas(canvas).catch(() => null);
          if (hit) {
            setBarcodeEngine(hit.engine);
            setGtinFrom('barcode');
            setGtin(hit.gtin);
          } else setNoBarcode(true);
        }
        const { ocr: res, reading: read } = await readPanelImage(canvas, null, 'photo', (st, p) => setStatus(`${st} ${Math.round(p * 100)}%`));
        setOcr(res);
        setReading(read);
        setStatus('');
      } catch (e) {
        setOcrError((e as Error).message);
        setStatus('');
      }
    },
    [gtin, photoUrl, resetReading, stopCamera],
  );

  const onPaste = useCallback(
    (text: string) => {
      stopCamera();
      setOcr(null);
      setOffset({ dx: 0, dy: 0 });
      setLabelOnFile(false);
      setReading(readPanel(text, 'paste', null));
      if (!gtin) setNoBarcode(true);
    },
    [gtin, stopCamera],
  );

  // --- verdict --------------------------------------------------------------------------------
  const notHartwell = !!gtin && lookup.state === 'done' && !lookup.data;
  const verdict: Verdict | null = useMemo(() => {
    if (labelOnFile && lookup.data) return computeVerdict({ lookup: lookup.data, reading: null });
    if (!reading) return null;
    if (!reading.gate.ok) return computeVerdict({ lookup: null, reading });
    if (gtin) {
      if (lookup.state === 'done' && lookup.data) return computeVerdict({ lookup: lookup.data, reading });
      if (lookup.state === 'error' || textOnly) return computeVerdict({ lookup: null, reading });
      return null;
    }
    return computeVerdict({ lookup: null, reading });
  }, [labelOnFile, lookup, reading, gtin, textOnly]);

  const overlay = useMemo(() => (ocr && reading ? buildOverlay(ocr, reading, verdict) : null), [ocr, reading, verdict]);

  const restart = () => {
    resetReading();
    setStatus('');
  };

  const source: Source | null = labelOnFile ? 'label-on-file' : (reading?.source ?? null);

  return (
    <div
      className={`mc-scan${verdict ? ' has-verdict' : ''}`}
      data-testid="scan-page"
      data-gtin={gtin ?? ''}
      data-verdict={verdict?.kind ?? ''}
      data-ocr-ms={ocr?.ms ?? ''}
      data-barcode-engine={barcodeEngine ?? ''}
    >
      <header className="mc-scan-head">
        <h1>Packet check</h1>
        <ProductLine gtin={gtin} gtinFrom={gtinFrom} lookup={lookup} job={props.job} />
      </header>

      <p className="mc-scan-sr" aria-live="polite">
        {status}
      </p>

      {mode === 'camera' && (
        <div className="mc-scan-stage" ref={stageRef}>
          <video ref={videoRef} className="mc-scan-video" playsInline muted autoPlay />
          {!overlay && (
            <div
              className={`mc-scan-guide${steady ? ' is-steady' : ''}`}
              style={{ left: `${GUIDE.x * 100}%`, top: `${GUIDE.y * 100}%`, width: `${GUIDE.w * 100}%`, height: `${GUIDE.h * 100}%` }}
            />
          )}
          {overlay && <Overlay model={overlay} el={stageSize} fit="cover" offset={offset} lost={lost} />}
          {status && <div className="mc-scan-status" data-testid="scan-status">{status}</div>}
          <div className="mc-scan-stage-actions">
            {!gtin && !textOnly && (
              <button type="button" className="mc-scan-chip" onClick={() => setTextOnly(true)}>
                No barcode? Check the text only
              </button>
            )}
            <button
              type="button"
              className="mc-scan-chip"
              onClick={() => {
                stopCamera();
                setMode('start');
                resetReading();
                setStatus('');
              }}
            >
              Stop camera
            </button>
          </div>
        </div>
      )}

      {mode === 'photo' && photoUrl && (
        <div className="mc-scan-photo">
          <img ref={photoRef} src={photoUrl} alt="The uploaded packet photo" />
          {overlay && <Overlay model={overlay} el={photoSize} fit="contain" />}
          {status && <div className="mc-scan-status" data-testid="scan-status">{status}</div>}
        </div>
      )}

      {notHartwell && !textOnly && (
        <section className="mc-scan-card" data-testid="not-hartwell">
          <p>
            <strong>Not a Hartwell product here.</strong> Barcode {gtin} is not in your product list.
          </p>
          <button type="button" className="mc-scan-btn" onClick={() => setTextOnly(true)}>
            Check the text only
          </button>
        </section>
      )}
      {lookup.state === 'error' && <p className="mc-scan-error">Could not look up barcode {gtin}: {lookup.error}. Checking the text only.</p>}
      {ocrError && (
        <section className="mc-scan-card is-grey" role="alert">
          <p>
            <strong>The text reader could not start.</strong> {ocrError}
          </p>
          <p>Type or paste the ingredient panel instead.</p>
        </section>
      )}
      {error && <p className="mc-scan-error" role="alert">{error}</p>}

      {verdict && (
        <VerdictSheet
          verdict={verdict}
          lookup={lookup.data}
          gtin={gtin}
          job={props.job}
          reading={reading}
          source={source}
          ocrMs={ocr?.ms ?? null}
          noBarcode={noBarcode && !gtin}
          capture={mode === 'camera' || mode === 'photo' ? captureRef.current : null}
          onRetry={restart}
        />
      )}

      {lookup.data && !verdict && !labelOnFile && (
        <p className="mc-scan-hint">
          <button type="button" className="mc-scan-link" onClick={() => setLabelOnFile(true)}>
            Compare with the label on file instead
          </button>
        </p>
      )}

      {(mode === 'start' || verdict?.kind === 'unreadable' || verdict?.kind === 'no-contains' || ocrError || cameraError || mode === 'paste') && (
        <StartPanel
          showCamera={mode !== 'camera'}
          cameraError={cameraError}
          onCamera={startCamera}
          onPhoto={onPhoto}
          onPaste={(t) => {
            setMode((m) => (m === 'start' ? 'paste' : m));
            onPaste(t);
          }}
          pasteOpen={!!ocrError || verdict?.kind === 'unreadable' || verdict?.kind === 'no-contains' || !!cameraError}
        />
      )}
    </div>
  );
}

function ProductLine({ gtin, gtinFrom, lookup, job }: { gtin: string | null; gtinFrom: string | null; lookup: LookupState; job?: string }) {
  if (!gtin) return <p className="mc-scan-sub">Scan the barcode, then the ingredient panel. Nothing leaves this phone unless you tap Report.</p>;
  if (lookup.state === 'loading') return <p className="mc-scan-sub">Looking up {gtin}…</p>;
  if (lookup.data) {
    const d = lookup.data;
    return (
      <p className="mc-scan-sub" data-testid="product">
        <strong>{d.product}</strong> · label v{d.labelVersion} · {gtin}
        {gtinFrom === 'barcode' ? ' (from barcode)' : ''}
        {job ? ` · print job ${job}` : ''}
        {d.openChanges.length ? ` · ${d.openChanges.length} open change${d.openChanges.length > 1 ? 's' : ''}` : ''}
      </p>
    );
  }
  return <p className="mc-scan-sub">Barcode {gtin}</p>;
}

function StartPanel(props: {
  showCamera: boolean;
  cameraError: string | null;
  onCamera: () => void;
  onPhoto: (f: File | undefined) => void;
  onPaste: (text: string) => void;
  pasteOpen: boolean;
}) {
  const [paste, setPaste] = useState(props.pasteOpen);
  const [text, setText] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (props.pasteOpen) setPaste(true);
  }, [props.pasteOpen]);
  return (
    <section className="mc-scan-start" aria-label="Ways to check a packet">
      {props.cameraError && (
        <p className="mc-scan-error" role="alert">
          {props.cameraError}
        </p>
      )}
      <div className="mc-scan-actions">
        {props.showCamera && !props.cameraError && (
          <button type="button" className="mc-scan-btn is-primary" onClick={props.onCamera} data-testid="start-camera">
            Start camera
          </button>
        )}
        <button type="button" className="mc-scan-btn" onClick={() => fileRef.current?.click()}>
          Upload a photo
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          data-testid="photo-input"
          aria-label="Upload a photo of the packet"
          onChange={(e) => {
            props.onPhoto(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button type="button" className="mc-scan-btn" aria-expanded={paste} onClick={() => setPaste((p) => !p)}>
          Paste text
        </button>
      </div>
      <p className="mc-scan-note">Photograph the packet only: no people, no screens.</p>
      {paste && (
        <form
          className="mc-scan-paste"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) props.onPaste(text);
          }}
        >
          <label htmlFor="mc-scan-paste">Ingredient panel text, including the CONTAINS line</label>
          <textarea id="mc-scan-paste" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="INGREDIENTS: … CONTAINS: WHEAT, MILK, SOY." />
          <button type="submit" className="mc-scan-btn is-primary" disabled={!text.trim()}>
            Check this text
          </button>
        </form>
      )}
    </section>
  );
}

function VerdictSheet(props: {
  verdict: Verdict;
  lookup: GtinLookup | null;
  gtin: string | null;
  job?: string;
  reading: PacketReading | null;
  source: Source | null;
  ocrMs: number | null;
  noBarcode: boolean;
  capture: HTMLCanvasElement | null;
  onRetry: () => void;
}) {
  const api = useContext(ScanApiContext);
  const { verdict: v, lookup } = props;
  const [savePhoto, setSavePhoto] = useState(false);
  const [saving, setSaving] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
  const [saveMsg, setSaveMsg] = useState('');
  useEffect(() => {
    setSaving('idle');
    setSaveMsg('');
  }, [v]);

  const canSave = !!props.gtin && v.kind !== 'unreadable';
  const canPhoto = !!props.capture && !!api.uploadPhoto;

  const report = async () => {
    if (!props.gtin) return;
    setSaving('saving');
    try {
      let photoKey: string | undefined;
      let note = '';
      if (savePhoto && props.capture && api.uploadPhoto) {
        const blob = await new Promise<Blob | null>((r) => props.capture!.toBlob(r, 'image/jpeg', 0.85));
        try {
          photoKey = (blob && (await api.uploadPhoto(blob))) || undefined;
          if (!photoKey) note = ' The photo could not be stored here, so only the text was saved.';
        } catch {
          note = ' The photo upload failed, so only the text was saved.';
        }
      }
      const issueKey = props.job ?? lookup?.openChanges[0]?.issueKey;
      const { id } = await api.savePacketCheck({
        gtin: props.gtin,
        issueKey,
        ocrText: props.reading?.cleaned ?? '',
        photoKey,
        result: {
          verdict: v.kind,
          missing: 'missing' in v ? v.missing : [],
          declared: 'declared' in v ? v.declared : null,
          recipeAllergens: 'recipeAllergens' in v ? v.recipeAllergens : null,
          extraDeclared: 'extraDeclared' in v ? v.extraDeclared : [],
          product: lookup?.product ?? null,
          labelVersion: lookup?.labelVersion ?? null,
          source: props.source,
          gate: props.reading?.gate ?? null,
          ocrMs: props.ocrMs,
        },
      });
      setSaving('done');
      setSaveMsg(`Reported${issueKey ? ` on ${issueKey}` : ''} (check ${id}).${note}`);
    } catch (e) {
      setSaving('error');
      setSaveMsg(`Could not report: ${(e as Error).message}`);
    }
  };

  let tone: 'good' | 'bad' | 'grey' = 'grey';
  let title = '';
  let body: React.ReactNode = null;
  if (v.kind === 'unreadable') {
    title = "Can't read clearly. Try flatter or brighter";
    body = (
      <>
        <p>{v.reason} This is not a verdict. Flatten the packet, move to brighter light and try again, or paste the text below.</p>
      </>
    );
  } else if (v.kind === 'no-contains') {
    title = "The CONTAINS line wasn't found on this packet";
    body = (
      <p>
        The recipe as it will be contains <strong>{names(v.recipeAllergens)}</strong>. Fit the CONTAINS line inside the box and try again, or paste
        the text.
      </p>
    );
  } else if (v.kind === 'match') {
    tone = 'good';
    title = 'Match';
    body = (
      <p>
        Every allergen in the {v.declaredFrom === 'packet' ? 'recipe as it will be' : 'recipe'} ({names(v.recipeAllergens)}) is on{' '}
        {v.declaredFrom === 'packet' ? "this packet's CONTAINS line" : 'the label on file'}.
      </p>
    );
  } else if (v.kind === 'missing') {
    tone = 'bad';
    title = `Not declared: ${names(v.missing)}`;
    body = (
      <ul className="mc-scan-missing">
        {v.missing.map((a) => {
          const ch = lookup?.openChanges.find((c) => c.allergen === a);
          return (
            <li key={a}>
              <strong>{allergenName(a)}</strong>: in the new recipe, not on {v.declaredFrom === 'packet' ? 'this packet' : 'the label on file'}
              {ch ? <span className="mc-scan-ref"> (open change {ch.requestKey})</span> : null}
            </li>
          );
        })}
      </ul>
    );
  } else if (v.kind === 'text-only') {
    // Never green: without a product match the packet was not compared with the recipe as it will be.
    tone = v.missing.length ? 'bad' : 'grey';
    title = v.missing.length
      ? `Not declared: ${names(v.missing)}`
      : v.declared
        ? props.noBarcode
          ? 'Not checked against the recipe: no barcode read'
          : 'Printed list and CONTAINS line agree (text only)'
        : 'No CONTAINS line found';
    body = (
      <>
        <p>
          Text only{props.noBarcode ? ' (no barcode read)' : props.gtin ? ' (not a Hartwell product)' : ''}. Allergens in the printed list:{' '}
          <strong>{names(v.found)}</strong>. CONTAINS line: <strong>{v.declared ? names(v.declared) : 'not found'}</strong>.
        </p>
        {v.missing.map((a) => (
          <p key={a}>
            <strong>{allergenName(a)}</strong>: in the printed list, not in its CONTAINS line.
          </p>
        ))}
        {props.noBarcode ? (
          <p>The printed text agreeing with itself says nothing about a supplier change. Scan the barcode again or type it, to compare with the recipe.</p>
        ) : null}
      </>
    );
  }

  const extra = 'extraDeclared' in v ? v.extraDeclared : [];
  const pal = 'precautionaryOnly' in v ? v.precautionaryOnly : [];
  const unknowns = 'unknowns' in v ? v.unknowns : [];

  return (
    <section className={`mc-scan-sheet is-${tone}`} aria-live="assertive" data-testid="verdict-sheet" data-tone={tone}>
      <h2 data-testid="verdict-title">{title}</h2>
      {body}
      {extra.length > 0 && (
        <p className="mc-scan-soft">
          The {v.kind === 'text-only' ? 'CONTAINS line' : 'packet'} also declares {names(extra)}, which the {v.kind === 'text-only' ? 'printed list' : 'new recipe'}{' '}
          no longer has. Not a safety risk, but the label is out of date.
        </p>
      )}
      {pal.length > 0 && <p className="mc-scan-soft">{names(pal)} appears only in a "may contain" statement, which does not declare an ingredient.</p>}
      {unknowns.length > 0 && (
        <p className="mc-scan-soft">
          Ask the supplier about: {unknowns.map((u) => u.term).join(', ')} (no sub-ingredients given).
        </p>
      )}
      {props.reading && props.reading.source !== 'paste' && v.kind !== 'unreadable' && (
        <details className="mc-scan-details">
          <summary>What was read</summary>
          <p>
            <strong>Ingredients:</strong> {props.reading.ingredients}
          </p>
          <p>
            <strong>CONTAINS line:</strong> {props.reading.containsLine ?? 'not found'}
          </p>
          <p className="mc-scan-meta">
            Confidence {props.reading.gate.meanConfidence}, known words {Math.round(props.reading.gate.knownRatio * 100)}%
            {props.ocrMs != null ? `, read in ${(props.ocrMs / 1000).toFixed(1)} s` : ''}.
          </p>
        </details>
      )}
      <div className="mc-scan-sheet-actions">
        {canSave && (v.kind === 'missing' || (v.kind === 'text-only' && v.missing.length > 0)) && (
          <>
            {canPhoto && (
              <label className="mc-scan-check">
                <input type="checkbox" checked={savePhoto} onChange={(e) => setSavePhoto(e.target.checked)} /> Save photo (30 days)
              </label>
            )}
            <button type="button" className="mc-scan-btn is-danger" onClick={report} disabled={saving === 'saving' || saving === 'done'} data-testid="report">
              {saving === 'saving' ? 'Reporting…' : saving === 'done' ? 'Reported' : 'Report to owner'}
            </button>
          </>
        )}
        {canSave && v.kind === 'match' && (
          <button type="button" className="mc-scan-btn" onClick={report} disabled={saving === 'saving' || saving === 'done'}>
            {saving === 'done' ? 'Saved' : 'Save this check'}
          </button>
        )}
        {(v.kind === 'unreadable' || v.kind === 'no-contains') && (
          <button type="button" className="mc-scan-btn is-primary" onClick={props.onRetry}>
            Try again
          </button>
        )}
      </div>
      {canSave && v.kind !== 'match' && <p className="mc-scan-note">Photograph the packet only: no people, no screens.</p>}
      {saveMsg && (
        <p className={saving === 'error' ? 'mc-scan-error' : 'mc-scan-ok'} role="status" data-testid="report-status">
          {saveMsg}
        </p>
      )}
    </section>
  );
}
