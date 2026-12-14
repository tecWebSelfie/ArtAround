/**
 * Auth: what a username may be, shared by the sign-up form (instant
 * feedback) and the `users` collection (the rule itself: the REST API takes
 * sign-ups without the form). Letters, numbers, dots, dashes and
 * underscores, so a username never reads as an email or carries spaces or
 * slashes; at least 3 characters.
 */
export const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/
export const USERNAME_MIN_LENGTH = 3

/** Why a username breaks the rules, or null when it follows them. */
export function usernameProblem(username: string): 'too-short' | 'invalid' | null {
  if (username.length < USERNAME_MIN_LENGTH) return 'too-short'
  if (!USERNAME_PATTERN.test(username)) return 'invalid'
  return null
}
