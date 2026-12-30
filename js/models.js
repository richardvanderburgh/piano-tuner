// The piano styles the 3D view can show. Saved with each piano.
export const MODEL_IDS = ['concert', 'salon', 'baby', 'studio', 'console', 'spinet'];
export const DEFAULT_MODEL = 'concert';
export const isModel = (id) => MODEL_IDS.includes(id);
