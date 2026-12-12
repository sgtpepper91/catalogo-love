const mxn = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
export const money = (centavos: number) => mxn.format(centavos / 100);
const timeZone = 'America/Mexico_City';
const short = new Intl.DateTimeFormat('es-MX', {
  timeZone,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
export const date = (n: number) => short.format(n);
const day = new Intl.DateTimeFormat('sv-SE', { timeZone });
export const dayKey = (n: number) => day.format(n);
export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
