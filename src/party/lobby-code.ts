export const CODE_LENGTH = 4;

/** Accepts a code however it was typed: lower case, spaces, dashes. */
export const cleanCode = (raw: unknown): string =>
  typeof raw === 'string' ? raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH) : '';
