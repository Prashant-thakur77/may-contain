// Shared behaviour for every page: smooth scroll, header hide/show, reading progress, contents drawer,
// reveals, and the footer finale. Content is readable without any of it.
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CustomEase } from 'gsap/CustomEase';

gsap.registerPlugin(ScrollTrigger, CustomEase);
CustomEase.create('press', '0.2,0.8,0.1,1');
CustomEase.create('stamp', 'M0,0 C0.3,0 0.38,1.08 0.45,1.08 0.55,1.08 0.6,0.97 0.7,0.97 0.8,0.97 0.85,1 1,1');

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
export const motion = { reduce, touch, gsap, ScrollTrigger };
(window as any).__mc = motion;

// ---------- smooth scroll ----------
let lenis: Lenis | null = null;
if (!reduce && !touch) {
  lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 1 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

// ---------- header hides on scroll down, returns on scroll up ----------
const top = document.querySelector<HTMLElement>('.topbar');
const bar = document.querySelector<HTMLElement>('[data-progress]');
let lastY = scrollY;
const onScroll = () => {
  const y = scrollY;
  if (top) top.classList.toggle('hidden', y > 220 && y > lastY && !document.querySelector('dialog[open]'));
  lastY = y;
  if (bar) {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
  }
};
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// ---------- contents drawer ----------
const dlg = document.getElementById('contents') as HTMLDialogElement | null;
document.querySelectorAll('[data-open-contents]').forEach((b) =>
  b.addEventListener('click', () => {
    if (!dlg) return;
    if (dlg.open) dlg.close();
    else { dlg.showModal(); lenis?.stop(); }
  }),
);
dlg?.querySelector('[data-close-contents]')?.addEventListener('click', () => dlg.close());
dlg?.addEventListener('close', () => lenis?.start());
dlg?.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

// ---------- reveals: lines rise from a mask, once ----------
if (!reduce) {
  gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
    const kids = el.dataset.reveal === 'children' ? Array.from(el.children) : [el];
    gsap.from(kids, {
      y: 28, opacity: 0, duration: 0.82, ease: 'press', stagger: 0.06,
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });
  // numbers count up when they enter (only plain integers; text like "93.8% to 95.0%" stays as written)
  gsap.utils.toArray<HTMLElement>('[data-count]').forEach((el) => {
    const raw = el.textContent ?? '';
    const m = raw.match(/^([\d,]+)(.*)$/);
    if (!m) return;
    const to = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(to) || to < 10) return;
    const o = { v: 0 };
    ScrollTrigger.create({
      trigger: el, start: 'top 90%', once: true,
      onEnter: () => gsap.to(o, { v: to, duration: 1.2, ease: 'press', onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString('en-US') + m[2]; }, onComplete: () => { el.textContent = raw; } }),
    });
  });
}

// ---------- finale: the old Contains line falls into the case, the new one is set ----------
const finale = document.querySelector<HTMLElement>('[data-finale]');
if (finale) {
  const sorts = Array.from(finale.querySelectorAll<HTMLElement>('[data-old] .sort'));
  const words = Array.from(finale.querySelectorAll<HTMLElement>('[data-new] .w'));
  const strike = finale.querySelector<SVGPathElement>('.strike');
  const caret = finale.querySelector<SVGPathElement>('.caret');
  const ins = finale.querySelector<SVGTextElement>('.ins');
  if (reduce) {
    gsap.set(sorts, { opacity: 0 });
  } else {
    gsap.set(words, { yPercent: -120, opacity: 0 });
    gsap.set([strike, caret], { strokeDashoffset: 1 });
    gsap.set(ins, { opacity: 0, y: -10 });
    const tl = gsap.timeline({ paused: true });
    const caseEl = finale.querySelector<HTMLElement>('.case')!;
    tl.add(() => {}, 0);
    sorts.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      const c = caseEl.getBoundingClientRect();
      const fall = c.bottom - r.bottom - 2;
      const drift = gsap.utils.random(-40, 40);
      tl.to(s, { y: fall - (i % 3) * 14, x: drift, rotation: gsap.utils.random(-70, 70), duration: gsap.utils.random(0.55, 0.85), ease: 'power2.in' }, 0.15 + i * 0.03);
      tl.to(s, { y: `-=${gsap.utils.random(6, 14)}`, duration: 0.12, ease: 'power1.out', yoyo: true, repeat: 1 }, '>');
    });
    tl.to(sorts, { opacity: 0.18, duration: 0.4 }, '>+0.2');
    tl.to(words, { yPercent: 0, opacity: 1, duration: 0.5, ease: 'stamp', stagger: 0.12 }, '<');
    tl.to(strike, { strokeDashoffset: 0, duration: 0.35, ease: 'power2.out' }, '>+0.1');
    tl.to(caret, { strokeDashoffset: 0, duration: 0.3, ease: 'power2.out' }, '>');
    tl.to(ins, { opacity: 1, y: 0, duration: 0.3, ease: 'press' }, '>-0.05');
    ScrollTrigger.create({ trigger: finale, start: 'top 70%', once: true, onEnter: () => tl.play() });
  }
}

// ---------- screen captures open full size ----------
const zoom = document.getElementById('zoom') as HTMLDialogElement | null;
if (zoom) {
  const zi = zoom.querySelector<HTMLImageElement>('[data-zoom-img]')!;
  document.querySelectorAll<HTMLImageElement>('.fig img[src^="/screens/"]').forEach((img) => {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'zoom-open'; btn.setAttribute('aria-label', `Open full size: ${img.alt}`);
    img.parentElement!.style.position = 'relative';
    img.parentElement!.appendChild(btn);
    btn.addEventListener('click', () => { zi.src = img.src; zi.alt = img.alt; zoom.showModal(); lenis?.stop(); });
  });
  zoom.querySelector('[data-zoom-close]')!.addEventListener('click', () => zoom.close());
  zoom.addEventListener('click', (e) => { if (e.target === zoom) zoom.close(); });
  zoom.addEventListener('close', () => lenis?.start());
}
