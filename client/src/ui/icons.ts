// Pictogrammes des lieux de la Balade, dessinés dans un carré de 20 autour de zéro
const DRAWN: Record<string, string> = {
  cathedrale: 'M-7 9V-1H-4V-4L-2.5-10-1-4V-1H7V9H2V5a2 2 0 0 0-4 0V9Z',
  kleber: 'M-5 9V6H-3V1H3V6H5V9Z M-1.6 0V-5H1.6V0Z M0-10a2 2 0 1 0 .01 0Z',
  vauban: 'M-10 7V-1H-8V-6H-4V-1H-2V-6H2V-1H4V-6H8V-1H10V7H7.5V5a1.5 1.5 0 0 0-3 0V7H1.5V5a1.5 1.5 0 0 0-3 0V7H-4.5V5a1.5 1.5 0 0 0-3 0V7Z',
  gare: 'M-5-9H5a2 2 0 0 1 2 2V3a2 2 0 0 1-2 2H-5a2 2 0 0 1-2-2V-7a2 2 0 0 1 2-2Z M-5-6V-1H5V-6Z M-5 6H-2L-4 9H-7Z M5 6H2L4 9H7Z',
  republique: 'M-9 8V2H-5V-1a5 5 0 0 1 10 0V2H9V8Z M-1-6.5V-10H1V-6.5Z',
  parlement: 'M-9 8V-2L9-8V8Z M-6 5H-3.5V0H-6Z M-1.2 5H1.2V-1H-1.2Z M3.5 5H6V-3H3.5Z',
  orangerie: 'M-1.5 9V4H-5a4 4 0 0 1-1.5-7.5a4.5 4.5 0 0 1 3-5a4.5 4.5 0 0 1 7 0a4.5 4.5 0 0 1 3 5a4 4 0 0 1-1.5 7.5H1.5V9Z',
  meinau: 'M0-9a9 9 0 1 0 .01 0Z M0-4.5L4.3-1.4 2.7 3.6H-2.7L-4.3-1.4Z',
  deuxrives: 'M-10 4Q0-11 10 4L8 5.5Q0-5-8 5.5Z M-10 6.5H10V9H-10Z',
  zenith: 'M-9 6L-7-4Q0-8 8-6L9 5Q0 9-9 6Z M-6 0L7-2.4V0L-6 2.4Z',
  aeroport: 'M0-10L1.5-7V-3L9 2V4L1.5 2V6L4 8V9.5L0 8.5-4 9.5V8L-1.5 6V2L-9 4V2L-1.5-3V-7Z',
  achard: 'M-9-4q3-4 6 0t6 0t6 0V-1q-3 4-6 0t-6 0t-6 0Z M-9 4q3-4 6 0t6 0t6 0V7q-3 4-6 0t-6 0t-6 0Z',
  pourtales: 'M-9 8V-4L-6.5-9-4-4V-1H4V-4L6.5-9 9-4V8H2V4H-2V8Z',
  fortrapp: 'M0-10L3-4 9.5-3 5 2 6 8.5 0 5.5-6 8.5-5 2-9.5-3-3-4Z',
};
export const icons = new Map(Object.entries(DRAWN).map(([id, d]) => [id, new Path2D(d)]));
