export const PASSWORD_REQUIREMENTS = 'Use at least 8 characters, including an uppercase letter, a lowercase letter, a number, and a symbol (such as ! or @).'

// Match the character groups supported by Supabase Auth; spaces and non-ASCII
// letters are not substitutes for a required ASCII symbol or letter.
const SYMBOLS = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~"

export function meetsPasswordRequirements(password: string): boolean {
  return Array.from(password).length >= 8 && /[A-Z]/.test(password) &&
    /[a-z]/.test(password) && /[0-9]/.test(password) &&
    Array.from(password).some(character => SYMBOLS.includes(character))
}
