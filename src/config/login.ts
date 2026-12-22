export type LoginFields = { email: string; password: string }
export type LoginErrors = Partial<Record<keyof LoginFields, string>>

export function validateLogin(fields: LoginFields): LoginErrors {
  const errors: LoginErrors = {}
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) errors.email = 'Enter a valid email address.'
  // Login must accept existing passwords exactly as entered; signup policy is separate.
  if (!fields.password.length) errors.password = 'Enter your password.'
  return errors
}
