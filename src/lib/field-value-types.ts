/**
 * Permissions / hardening: `wrongTypedField` finds a write-body value whose type its
 * field can't hold (N13, N80), so bad input gets a 400 instead of a 500. Used by
 * `plugins/requestGuards.ts`.
 */

import type { Field } from 'payload'

/**
 * The first value of a write body whose type its field can't hold, as a
 * dotted path, or null when every value checked fits. Payload validates
 * values only after its own hooks and casts have run, and a wrong type got
 * there first: `title: {a: 1}`, `price: "abc"`, `name.firstName: ["x"]` or a
 * rich text whose `children` is not a list crashed with a bare 500 (N13,
 * N80). Checked here: text-like fields hold strings, numbers numbers,
 * checkboxes booleans, groups objects, arrays lists of rows, rich text a
 * Lexical tree. Everything else (relationships, uploads, dates, JSON, …) is
 * left to Payload's own validation. A localized field may also hold one
 * value per locale (`{ en: …, it: … }`).
 */
export function wrongTypedField(fields: Field[], data: unknown, path = ''): string | null {
  if (!isObject(data)) return null
  for (const field of fields) {
    // Layout-only fields (row, collapsible, unnamed tabs) share the parent's level.
    const found =
      'name' in field && field.name
        ? namedFieldProblem(field, data, path)
        : wrongTypedField(layoutChildren(field), data, path)
    if (found) return found
  }
  return null
}

/** The fields a layout-only field (no name of its own) lays out. */
function layoutChildren(field: Field): Field[] {
  if (field.type === 'tabs') {
    // A named tab stores its fields under its name, like a group.
    return field.tabs.flatMap((tab) =>
      'name' in tab && tab.name
        ? [{ type: 'group', name: tab.name, fields: tab.fields } as Field]
        : tab.fields,
    )
  }
  return 'fields' in field ? field.fields : []
}

/** The dotted path of the first wrongly typed value of one named field, or null. */
function namedFieldProblem(
  field: Field & { name: string },
  data: Record<string, unknown>,
  path: string,
): string | null {
  const value = data[field.name]
  if (value === undefined || value === null) return null
  const at = path ? `${path}.${field.name}` : field.name
  const localized = 'localized' in field && field.localized
  const values = localized && isObject(value) && !isLexical(value) ? Object.values(value) : [value]
  for (const one of values) {
    if (one === null || one === undefined) continue
    if (!fits(field, one)) return at
    const nested = nestedProblem(field, one, at)
    if (nested) return nested
  }
  return null
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isLexical = (value: Record<string, unknown>) => 'root' in value

/** Whether one value has the shape its field stores. */
function fits(field: Field, value: unknown): boolean {
  const many = 'hasMany' in field && field.hasMany
  const each = (check: (item: unknown) => boolean) =>
    many ? Array.isArray(value) && value.every(check) : check(value)
  switch (field.type) {
    case 'text':
    case 'textarea':
    case 'email':
    case 'code':
    case 'select':
    case 'radio':
      return each((item) => typeof item === 'string')
    case 'number':
      return each(
        (item) =>
          (typeof item === 'number' && Number.isFinite(item)) ||
          (typeof item === 'string' && item.trim() !== '' && Number.isFinite(Number(item))),
      )
    case 'checkbox':
      return typeof value === 'boolean'
    case 'group':
      return isObject(value)
    case 'array':
      return Array.isArray(value) && value.every(isObject)
    case 'richText':
      return isLexicalTree(value)
    // Left to Payload's own validation (see above); listed so a new field
    // type has to be placed on one side or the other.
    case 'blocks':
    case 'collapsible':
    case 'date':
    case 'join':
    case 'json':
    case 'point':
    case 'relationship':
    case 'row':
    case 'tabs':
    case 'ui':
    case 'upload':
      return true
  }
}

/** Problems inside a group's or an array's own fields. */
function nestedProblem(field: Field, value: unknown, at: string): string | null {
  if (field.type === 'group' && 'fields' in field) {
    return wrongTypedField(field.fields, value, at)
  }
  if (field.type === 'array' && Array.isArray(value)) {
    for (const [index, row] of value.entries()) {
      const found = wrongTypedField(field.fields, row, `${at}.${index}`)
      if (found) return found
    }
  }
  return null
}

/** A Lexical editor state: a `root` node, and every `children` a list of nodes. */
function isLexicalTree(value: unknown) {
  if (!isObject(value) || !isObject(value.root)) return false
  const stack: unknown[] = [value.root]
  while (stack.length) {
    const node = stack.pop()
    if (!isObject(node)) return false
    if (node.children === undefined) continue
    if (!Array.isArray(node.children)) return false
    stack.push(...node.children)
  }
  return true
}
