// Plain-language out-of-memory wording and diagnostics helpers. Pure JS (no DOM, no Node): shared by the page and tests.

/** Above this WASM heap size (MB = 1,000,000 bytes), Blood trap code 7 is treated as out of memory. */
export const WASM_MEMORY_HIGH = 512e6;

/** Live GPU memory thresholds by quality level (0 low, 1 medium, 2 high), matching HEAVY in cli/lib/weight.mjs. */
export const CARD_LIMIT = [250e6, 450e6, 750e6];

const mb = (n) => Math.round((n || 0) / 1e6);

/** Same address with `level=low`, keeping `seed` and other query parameters. Null for non-navigable URLs. */
export function lowerQualityUrl(href) {
  if (typeof href !== 'string' || !href) return null;
  try {
    const u = new URL(href);
    if (!['http:', 'https:', 'file:'].includes(u.protocol)) return null;
    u.searchParams.set('level', 'low');
    return u.toString();
  } catch { return null; }
}

/** Actionable fix text for developer tools (`orc play`, `orc see`, `orc check`). */
export function memoryFix(kind) {
  return kind === 'card'
    ? 'Lower texture resolution (1024 or 512 instead of 2048), reduce loaded models, or test with --level low. Run orc see --json to inspect drawn.memory.'
    : 'Reduce loaded model and texture sizes, or check for a list that grows without end. Run orc see --json to inspect drawn.memory and heaviestModels.';
}

/** Live byte summary in plain MB (1e6) for tool diagnostics; never shown on the player stop screen. */
export function formatBytesNote({ wasmBytes = 0, textureBytes = 0, screenBytes = 0, bufferBytes = 0, peakWaitingBytes = 0 } = {}, { includeWasm = true } = {}) {
  const parts = [];
  if (includeWasm && wasmBytes > 0) parts.push(`${mb(wasmBytes)} MB wasm`);
  const gpu = (textureBytes || 0) + (screenBytes || 0) + (bufferBytes || 0);
  if (gpu > 0) parts.push(`${mb(gpu)} MB live GPU (${mb(textureBytes)} MB textures, ${mb(screenBytes)} MB screen/shadows, ${mb(bufferBytes)} MB buffers)`);
  if (peakWaitingBytes > 0) parts.push(`${mb(peakWaitingBytes)} MB largest hand-over`);
  return parts.join(', ');
}

/** Plain-language stop screen for players: `{ title, text, link }`. Never names internal files, traps, or query strings to type. */
export function stopScreen({ kind = 'game', memory = false, level = 1, href = '', message = '', cardBytes = 0 } = {}) {
  const lowHref = level > 0 ? lowerQualityUrl(href) : null;
  if (memory) {
    const card = kind === 'card';
    const title = card ? 'Not enough graphics memory' : 'The game ran out of memory';
    const base = card
      ? 'This computer’s graphics card didn’t have enough memory for the game'
      : 'The game needed more memory than this browser gave it';
    if (lowHref) return { title, text: `${base} at this quality.`, link: { label: 'Open in lower quality', href: lowHref } };
    return { title, text: `${base}. Close other tabs and programs and try again.`, link: null };
  }
  if (kind === 'lost') {
    const limit = CARD_LIMIT[level] ?? CARD_LIMIT[1];
    if (cardBytes >= limit) {
      if (lowHref) return { title: 'The graphics card stopped responding', text: 'Reload the page to go on. If it happens again, open it in lower quality.', link: { label: 'Open in lower quality', href: lowHref } };
      return { title: 'The graphics card stopped responding', text: 'Reload the page to go on. Close other tabs and programs if it happens again.', link: null };
    }
    return { title: 'The graphics card stopped responding', text: 'Reload the page to go on.', link: null };
  }
  return { title: 'The game stopped', text: `${message} Reload the page to start again.`, link: null };
}
