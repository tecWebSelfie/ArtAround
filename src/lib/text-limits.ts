/**
 * Length caps of the names and titles every card shows, shared by the
 * collections and the editing forms. They had none: a REST call could store
 * a megabyte title, and a paid content titled past Stripe's 500-character
 * metadata couldn't be checked out. Production's longest stay well below
 * (titles ~42, museum names ~47, work names ~81).
 */
export const TITLE_MAX_LENGTH = 120
export const MUSEUM_NAME_MAX_LENGTH = 100
export const WORK_NAME_MAX_LENGTH = 200
