// Launch Playwright's Chromium; when the exact build this Playwright version expects is not
// downloaded, fall back to the newest Chromium already in the Playwright cache.
import { chromium } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export function cachedChromium() {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), '.cache', 'ms-playwright');
  if (!existsSync(root)) return undefined;
  const builds = readdirSync(root)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const b of builds) {
    for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-win/chrome.exe']) {
      const p = join(root, b, sub);
      if (existsSync(p)) return p;
    }
  }
  return undefined;
}

export async function launchChromium(options = {}) {
  try {
    return await chromium.launch(options);
  } catch (e) {
    const executablePath = cachedChromium();
    if (!executablePath || !/Executable doesn't exist/.test(String(e))) throw e;
    return chromium.launch({ ...options, executablePath });
  }
}
