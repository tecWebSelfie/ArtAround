/**
 * Auth: what a username may be, shared by the sign-up form (instant
 * feedback) and the `users` collection (the rule itself: the REST API takes
 * sign-ups without the form). Letters, numbers, dots, dashes and
 * underscores, so a username never reads as an email or carries spaces or
 * slashes; 3 to 30 characters (no cap but Payload's 40,000 let one
 * unbreakable word of thousands of letters reach every card and profile).
 */
export const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/
export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 30

/** Why a username breaks the rules, or null when it follows them. */
export function usernameProblem(username: string): 'too-short' | 'too-long' | 'invalid' | null {
  if (username.length < USERNAME_MIN_LENGTH) return 'too-short'
  if (username.length > USERNAME_MAX_LENGTH) return 'too-long'
  if (!USERNAME_PATTERN.test(username)) return 'invalid'
  return null
}
