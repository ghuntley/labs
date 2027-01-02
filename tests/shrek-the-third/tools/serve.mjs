// node tests/shrek-the-third/tools/serve.mjs [port]
import { serve } from './lib.mjs';
const s = await serve(+process.argv[2] || 8000); console.log(`${s.url}\n  ?ch=<id>&beat=<n>&auto=1&q=low&solo=1&nopause=1`);
