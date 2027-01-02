#!/usr/bin/env node
// Runs the runtime dressing solver offline. Reads { desc, items } as JSON on stdin (or from a file argument).
import fs from 'node:fs';
import { plan } from '../../runtime/build/plan.js';
const { desc, items } = JSON.parse(fs.readFileSync(process.argv[2] || 0, 'utf8'));
process.stdout.write(JSON.stringify(plan(desc, items)));
