// The pictures of the figures on the choice screen (src/avatar/page.ts), drawn from the people pack itself. Run it again
// when a figure changes. Needs the dev server of this checkout:
//
//   PORT=5231 pnpm dev
//   tools/team/browser-slot.sh env PORT=5231 node tools/assets/people/portraits.mjs [figure ...]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const OUT = join(import.meta.dirname, '../../../public/models/people/portraits');
const figures = process.argv.length > 2 ? process.argv.slice(2) : ['teen_kira', 'teen_player', 'player_alex'];
const browser = await chromium.launch({ channel: 'chromium', args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
mkdirSync(OUT, { recursive: true });
for (const id of figures) {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5174}/tools/assets/people/portraits.html`);
  await page.waitForFunction(() => 'draw' in window);
  const picture = await page.evaluate((f) => window.draw(f), id);
  const bytes = Buffer.from(picture.split(',')[1], 'base64');
  writeFileSync(join(OUT, `${id}.webp`), bytes);
  console.log(id, bytes.length);
  await page.close();
}
await browser.close();
