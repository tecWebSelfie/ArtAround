/**
 * What a new object is: a solid object, modelled by Mint, or a flat work
 * (`flatWork.surface`), built from its photo and hung on a wall.
 */
export type WorkKind = 'object' | 'framed' | 'bare'

/** The generation form's values, shared by the form and `useModelGeneration`. */
export type GenerationValues = {
  name: string
  prompt: string
  feedback: string
  kind: WorkKind
  /** A flat work's size in cm, without the frame ('' when unknown). */
  height: number | string
  width: number | string
}
