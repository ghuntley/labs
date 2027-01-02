// Chrome by default; WEBKIT=1 runs the same captures in Playwright's WebKit.
import { pw, launch as chrome } from '../tools/browser.mjs';
export const launch = () => (process.env.WEBKIT ? pw().webkit.launch() : chrome());
