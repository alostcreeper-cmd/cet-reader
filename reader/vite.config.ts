import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
const coverage = JSON.parse(fs.readFileSync(new URL('../vocabulary_coverage.json', import.meta.url), 'utf8'));
const forms = Object.fromEntries(coverage.words.map((w: { word: string; occurrences: { surface_form: string }[] }) => [w.word, [...new Set([w.word, ...w.occurrences.map(o => o.surface_form)])]]));
export default defineConfig({ plugins: [react()], base: './', define: { __HIGHLIGHT_FORMS__: JSON.stringify(forms) }, server: { strictPort: true, port: 5178 } });
