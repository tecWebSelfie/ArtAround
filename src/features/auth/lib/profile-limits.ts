/**
 * Length caps of a profile's names and bio, shared by the users collection
 * (`src/collections/Users.ts`) and the sign-up and profile forms. They had
 * none anywhere: a REST call could store a megabyte "name", shown on every
 * card and profile.
 */
export const NAME_MAX_LENGTH = 60
export const BIO_MAX_LENGTH = 500
