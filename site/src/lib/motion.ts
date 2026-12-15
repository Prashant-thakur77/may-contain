// One shared motion setup. Every script imports this module, so GSAP, its plugins and the named eases
// exist before any component uses them, whatever order the page loads its scripts in.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CustomEase } from 'gsap/CustomEase';

gsap.registerPlugin(ScrollTrigger, CustomEase);
CustomEase.create('press', '0.2,0.8,0.1,1');
CustomEase.create('stamp', 'M0,0 C0.3,0 0.38,1.08 0.45,1.08 0.55,1.08 0.6,0.97 0.7,0.97 0.8,0.97 0.85,1 1,1');

export const motion = {
  reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
  touch: matchMedia('(pointer: coarse)').matches,
  gsap,
  ScrollTrigger,
};

/** The job line in the bottom bar. state: true or 'held' shows red, 'released' shows green. */
export function setJob(text: string, state: boolean | 'held' | 'released' = false) {
  const job = document.querySelector<HTMLElement>('[data-job]');
  if (!job) return;
  job.textContent = text;
  job.classList.toggle('held', state === true || state === 'held');
  job.classList.toggle('released', state === 'released');
}
