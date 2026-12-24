const paths = {
  sound: 'M1 6h3V5h2V3h2V2h1v12H8v-1H6v-2H4v-1H1ZM10 5h1v1h1v4h-1v1h-1ZM12 2h1v1h1v2h1v6h-1v2h-1v1h-1v-2h1V4h-1Z',
  mute: 'M1 6h3V5h2V3h2V2h1v12H8v-1H6v-2H4v-1H1ZM10 5h2v2h1V5h2v2h-1v2h1v2h-2V9h-1v2h-2V9h1V7h-1Z',
  menu: 'M1 3h14v2H1ZM1 7h14v2H1ZM1 11h14v2H1Z',
  play: 'M4 1h2v1h2v2h2v1h2v2h2v2h-2v2h-2v1H8v2H6v1H4Z',
  left: 'M11 2H9v2H7v2H5v4h2v2h2v2h2v-4H9V6h2Z',
  right: 'M5 2h2v2h2v2h2v4H9v2H7v2H5v-4h2V6H5Z',
  arrow: 'M8 2h2v2h2v2h2v1h2v2h-2v1h-2v2h-2v2H8v-3h2v-1H0V6h10V5H8Z',
  endless: 'M0 6h1V4h5v1h1v1h2V5h1V4h5v2h1v4h-1v2h-5v-1H9v-1H7v1H6v1H1v-2H0ZM2 6v4h3V9h1V7H5V6Zm12 0h-3v1h-1v2h1v1h3Z',
  book: 'M0 3h2V2h4v1h4V2h4v1h2v10h-6v1H6v-1H0ZM2 4v7h4v1h1V5H6V4Zm12 0h-4v1H9v7h1v-1h4Z',
  trophy: 'M4 1h8v2h4v4h-1v1h-2v1h-2v1H9v3h3v2H4v-2h3v-3H5V9H3V8H1V7H0V3h4ZM2 4v2h1v1h1V4Zm12 0h-2v3h1V6h1Z',
  inspect: 'M3 1h6v1h2v2h1v5h-1v1h2v1h1v1h1v1h1v2h-1v1h-2v-1h-1v-1h-1v-1h-1v-2H9v1H3v-1H1V9H0V4h1V2h2ZM4 3v1H3v1H2v3h1v1h1v1h4V9h1V8h1V5H9V4H8V3Z',
  stamp: 'M6 0h4v1h1v4h-1v3h4v1h1v4H1V9h1V8h4V5H5V1h1ZM1 14h14v2H1Z',
  deck: 'M1 1h6v2h8v11H1ZM3 5v7h10V5Z',
  file: 'M3 1h10v14H3ZM5 4v2h6V4Zm0 4v1h6V8Zm0 3v1h4v-1Z',
  alert: 'M1 1h14v11H9v1H7v1H5v1H4v-3H1ZM7 3v5h2V3Zm0 6v2h2V9Z',
  dollar: 'M7 0h2v2h4v3h-2V4H5v3h8v7H9v2H7v-2H3v-3h2v1h6V9H3V2h4Z',
  calendar: 'M4 0h2v2h4V0h2v2h3v13H1V2h3ZM3 6v7h10V6Zm2 2h2v2H5Zm4 0h2v2H9Z',
  check: 'M1 7h3v2h2V7h2V5h2V3h2V1h3v4h-2v2h-2v2H9v2H7v2H4v-2H2V9H1Z',
  cross: 'M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2Z',
  chip: 'M3 3h10v10H3ZM5 5v6h6V5ZM7 7h2v2H7ZM5 0h2v3H5Zm4 0h2v3H9ZM5 13h2v3H5Zm4 0h2v3H9ZM0 5h3v2H0Zm0 4h3v2H0ZM13 5h3v2h-3Zm0 4h3v2h-3Z',
  drop: 'M7 0h2v2h1v2h1v1h1v2h1v1h1v5h-2v2H4v-2H2V8h1V7h1V5h1V4h1V2h1ZM4 9v3h1v1h2v-2H6V9Z',
};
export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 16 16" class="icon" shape-rendering="crispEdges"><path fill="currentColor" fill-rule="evenodd" d="${paths[name]}"/></svg>`;
}
