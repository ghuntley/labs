// Writes every voiced line for the renderer: node dump.mjs > lines.json
import { performed } from '../compile.mjs';
const { lines, barks } = performed();
process.stdout.write(JSON.stringify({ ...lines, ...barks }));
