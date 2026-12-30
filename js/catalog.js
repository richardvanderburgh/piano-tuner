// Published sizes for specific pianos, used when a search names one of them.
// Length and height are in metres.

export const CATALOG = [
  { keys: ['steinway', 'd'], label: 'Steinway Model D', kind: 'grand', length: 2.74, width: 1.56, finish: 'ebony' },
  { keys: ['steinway', 'c'], label: 'Steinway Model C', kind: 'grand', length: 2.27, width: 1.52, finish: 'ebony' },
  { keys: ['steinway', 'b'], label: 'Steinway Model B', kind: 'grand', length: 2.11, width: 1.48, finish: 'ebony' },
  { keys: ['steinway', 'a'], label: 'Steinway Model A', kind: 'grand', length: 1.88, width: 1.47, finish: 'ebony' },
  { keys: ['steinway', 'o'], label: 'Steinway Model O', kind: 'grand', length: 1.80, width: 1.46, finish: 'ebony' },
  { keys: ['steinway', 'm'], label: 'Steinway Model M', kind: 'grand', length: 1.70, width: 1.45, finish: 'ebony' },
  { keys: ['steinway', 's'], label: 'Steinway Model S', kind: 'grand', length: 1.55, width: 1.46, finish: 'ebony' },
  { keys: ['steinway', 'k-52'], label: 'Steinway K-52', kind: 'upright', height: 1.32, depth: 0.65, finish: 'ebony' },
  { keys: ['yamaha', 'cfx'], label: 'Yamaha CFX', kind: 'grand', length: 2.75, width: 1.60, finish: 'ebony' },
  { keys: ['yamaha', 'c7'], label: 'Yamaha C7', kind: 'grand', length: 2.27, width: 1.55, finish: 'ebony' },
  { keys: ['yamaha', 'c6'], label: 'Yamaha C6', kind: 'grand', length: 2.12, width: 1.54, finish: 'ebony' },
  { keys: ['yamaha', 'c3'], label: 'Yamaha C3', kind: 'grand', length: 1.86, width: 1.49, finish: 'ebony' },
  { keys: ['yamaha', 'c1'], label: 'Yamaha C1', kind: 'grand', length: 1.61, width: 1.49, finish: 'ebony' },
  { keys: ['yamaha', 'u3'], label: 'Yamaha U3', kind: 'upright', height: 1.31, depth: 0.65, finish: 'ebony' },
  { keys: ['yamaha', 'u1'], label: 'Yamaha U1', kind: 'upright', height: 1.21, depth: 0.61, finish: 'ebony' },
  { keys: ['yamaha', 'b1'], label: 'Yamaha b1', kind: 'upright', height: 1.09, depth: 0.57, finish: 'ebony' },
  { keys: ['kawai', 'gx-7'], label: 'Kawai GX-7', kind: 'grand', length: 2.29, width: 1.57, finish: 'ebony' },
  { keys: ['kawai', 'gl-30'], label: 'Kawai GL-30', kind: 'grand', length: 1.66, width: 1.50, finish: 'ebony' },
  { keys: ['kawai', 'k-800'], label: 'Kawai K-800', kind: 'upright', height: 1.34, depth: 0.65, finish: 'ebony' },
  { keys: ['kawai', 'k-300'], label: 'Kawai K-300', kind: 'upright', height: 1.22, depth: 0.61, finish: 'ebony' },
  { keys: ['kawai', 'k-200'], label: 'Kawai K-200', kind: 'upright', height: 1.14, depth: 0.57, finish: 'ebony' },
  { keys: ['boston', 'gp-215'], label: 'Boston GP-215', kind: 'grand', length: 2.15, width: 1.54, finish: 'ebony' },
  { keys: ['boston', 'gp-178'], label: 'Boston GP-178', kind: 'grand', length: 1.78, width: 1.51, finish: 'ebony' },
  { keys: ['boston', 'up-132'], label: 'Boston UP-132', kind: 'upright', height: 1.32, depth: 0.64, finish: 'ebony' },
  { keys: ['boston', 'up-126'], label: 'Boston UP-126', kind: 'upright', height: 1.26, depth: 0.62, finish: 'ebony' },
  { keys: ['baldwin', 'sd-10'], label: 'Baldwin SD-10', kind: 'grand', length: 2.72, width: 1.58, finish: 'ebony' },
  { keys: ['baldwin', 'r'], label: 'Baldwin Model R', kind: 'grand', length: 1.75, width: 1.50, finish: 'walnut' },
  { keys: ['essex', 'egp'], label: 'Essex grand', kind: 'grand', length: 1.73, width: 1.49, finish: 'ebony' },
];

const tokens = (text) => text.toLowerCase().replace(/[^a-z0-9-]+/g, ' ').trim().split(/\s+/).filter(Boolean);

export function matchCatalog(query) {
  const words = tokens(query);
  if (!words.length) return [];
  const hit = (key) => words.some((word) => word === key || (key.length > 1 && word.startsWith(key)));
  return CATALOG.filter((item) => item.keys.every(hit)).map((item) => ({ ...item, source: 'Catalog', url: '' }));
}
