export const f = v => { const s = (+v).toFixed(5).replace(/0+$/, ''); return s.endsWith('.') ? s + '0' : s; };
export const v3 = a => `vec3(${a.map(f).join(', ')})`;
