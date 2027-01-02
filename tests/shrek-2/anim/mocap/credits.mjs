// Writes assets/anim/CREDITS.md for the sources actually used.
const MIT = `Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;
const SRC = {
  rb: ['Microsoft Rocketbox Avatar Library', 'Copyright (c) 2020 Microsoft. MIT License, https://github.com/microsoft/Microsoft-Rocketbox'],
  s100: ['The 100STYLE Dataset - Ian Mason', 'Ian Mason, Sebastian Starke and Taku Komura, "Real-Time Style Modelling of Human Locomotion via Feature-Wise Transformations and Local Motion Phases" (2022). Licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). https://www.ianxmason.com/100style/'],
  cmu: ['CMU Graphics Lab Motion Capture Database', 'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Free for all uses. BVH conversion by Bruce Hahne.'],
  accad: ['Open Motion Project by ACCAD/The Ohio State University', 'Licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). https://accad.osu.edu/research/motion-lab/mocap-system-and-data'],
  ual: ['Universal Animation Library 1 and 2 by Quaternius', 'Dedicated to the public domain under CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/). https://quaternius.com/packs/universalanimationlibrary.html'],
};
export function credits(used) {
  let s = '# Animation credits\n\n`motion.bin` holds motion derived from the sources below. Clips were trimmed, retargeted to a shared skeleton, blended, mirrored, exaggerated and resampled by `tests/shrek-2/anim/mocap/build.mjs`. All other animation is original code.\n';
  for (const k of Object.keys(SRC)) if (used[k]) s += `\n## ${SRC[k][0]}\n\n${SRC[k][1]}\n\nTakes used: ${[...used[k]].sort().join(', ')}.\n`;
  if (used.rb) s += `\n## MIT License (Microsoft Rocketbox)\n\n${MIT}\n`;
  return s;
}
