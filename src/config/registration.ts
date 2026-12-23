import { meetsPasswordRequirements, PASSWORD_REQUIREMENTS } from './passwordPolicy'

export type RegistrationFields = {
  displayName: string
  email: string
  password: string
  confirmation: string
  acknowledged: boolean
}
export type RegistrationErrors = Partial<Record<keyof RegistrationFields, string>>

export function validateRegistration(fields: RegistrationFields): RegistrationErrors {
  const errors: RegistrationErrors = {}
  const name = fields.displayName.trim()
  if (!name || Array.from(name).length > 80) errors.displayName = 'Enter a display name of 1–80 characters.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) errors.email = 'Enter a valid email address.'
  if (!meetsPasswordRequirements(fields.password)) errors.password = PASSWORD_REQUIREMENTS
  if (!fields.confirmation || fields.password !== fields.confirmation) errors.confirmation = 'Passwords must match.'
  if (!fields.acknowledged) errors.acknowledged = 'Please acknowledge the development preview notice.'
  return errors
}
