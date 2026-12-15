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
type JobState = boolean | 'held' | 'released';
let jobState: JobState = false;
/** The slug line's job status. Phones show only the first two parts ("LP-1 · HELD"). */
export function setJob(text: string, state: JobState = false) {
  const job = document.querySelector<HTMLElement>('[data-job]');
  if (!job) return;
  const parts = text.split(' · ');
  job.textContent = parts.slice(0, 2).join(' · ');
  if (parts.length > 2) { const rest = document.createElement('span'); rest.className = 'rest'; rest.textContent = ' · ' + parts.slice(2).join(' · '); job.append(rest); }
  jobState = state;
  job.classList.toggle('held', state === true || state === 'held');
  job.classList.toggle('released', state === 'released');
}
export function getJob(): { text: string; state: JobState } | null {
  const job = document.querySelector<HTMLElement>('[data-job]');
  return job ? { text: job.textContent ?? '', state: jobState } : null;
}
