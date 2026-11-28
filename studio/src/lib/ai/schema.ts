// JSON-Schema builders for strict tools (every property required, additionalProperties: false,
// optional values as `anyOf [T, null]`) and a small validator for the same subset.

export type Schema =
  | { type: 'string'; description?: string; enum?: string[] }
  | { type: 'number' | 'integer' | 'boolean'; description?: string }
  | { type: 'null' }
  | { type: 'array'; items: Schema; description?: string }
  | { type: 'object'; properties: Record<string, Schema>; required: string[]; additionalProperties: false; description?: string }
  | { anyOf: Schema[]; description?: string };

export type ObjectSchema = Extract<Schema, { type: 'object' }>;

export const str = (description?: string): Schema => ({ type: 'string', ...(description ? { description } : {}) });
export const num = (description?: string): Schema => ({ type: 'number', ...(description ? { description } : {}) });
export const int = (description?: string): Schema => ({ type: 'integer', ...(description ? { description } : {}) });
export const bool = (description?: string): Schema => ({ type: 'boolean', ...(description ? { description } : {}) });
export const oneOf = (values: readonly string[], description?: string): Schema =>
  ({ type: 'string', enum: [...values], ...(description ? { description } : {}) });
export const arr = (items: Schema, description?: string): Schema => ({ type: 'array', items, ...(description ? { description } : {}) });

/** Optional field: the model sends null when it has no value. */
export function nullable(s: Schema): Schema {
  const { description, ...rest } = s as Schema & { description?: string };
  return { anyOf: [rest as Schema, { type: 'null' }], ...(description ? { description } : {}) };
}

/** Strict object: every property is required (use nullable() for optional ones). */
export function obj(properties: Record<string, Schema>, description?: string): ObjectSchema {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false, ...(description ? { description } : {}) };
}

/** Returns the first problem as a short German message, or null if the value matches. */
export function validate(schema: Schema, value: unknown, path = 'Eingabe'): string | null {
  if ('anyOf' in schema) {
    return schema.anyOf.some((s) => validate(s, value, path) === null) ? null : `${path}: Typ passt nicht`;
  }
  switch (schema.type) {
    case 'null': return value === null ? null : `${path}: erwartet null`;
    case 'string':
      if (typeof value !== 'string') return `${path}: erwartet Text`;
      if (schema.enum && !schema.enum.includes(value)) return `${path}: "${value}" ist nicht erlaubt (${schema.enum.join(', ')})`;
      return null;
    case 'number': return typeof value === 'number' && Number.isFinite(value) ? null : `${path}: erwartet Zahl`;
    case 'integer': return Number.isInteger(value) ? null : `${path}: erwartet ganze Zahl`;
    case 'boolean': return typeof value === 'boolean' ? null : `${path}: erwartet true oder false`;
    case 'array': {
      if (!Array.isArray(value)) return `${path}: erwartet Liste`;
      for (let i = 0; i < value.length; i++) {
        const e = validate(schema.items, value[i], `${path}[${i}]`);
        if (e) return e;
      }
      return null;
    }
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return `${path}: erwartet Objekt`;
      const v = value as Record<string, unknown>;
      for (const k of Object.keys(v)) if (!(k in schema.properties)) return `${path}.${k}: unbekanntes Feld`;
      for (const k of schema.required) if (!(k in v)) return `${path}.${k}: fehlt`;
      for (const [k, s] of Object.entries(schema.properties)) {
        const e = validate(s, v[k], `${path}.${k}`);
        if (e) return e;
      }
      return null;
    }
  }
}

const FORBIDDEN = ['minimum', 'maximum', 'multipleOf', 'minLength', 'maxLength', 'pattern', 'minItems', 'maxItems', 'format', 'default'];

/** Problems that make a schema invalid for strict tool use (used by the self-check script). */
export function strictProblems(schema: Schema, path = '$'): string[] {
  const out: string[] = [];
  for (const k of FORBIDDEN) if (k in (schema as object)) out.push(`${path}: ${k} nicht erlaubt`);
  if ('anyOf' in schema) schema.anyOf.forEach((s, i) => out.push(...strictProblems(s, `${path}.anyOf[${i}]`)));
  else if (schema.type === 'array') out.push(...strictProblems(schema.items, `${path}[]`));
  else if (schema.type === 'object') {
    if (schema.additionalProperties !== false) out.push(`${path}: additionalProperties muss false sein`);
    const keys = Object.keys(schema.properties);
    if (keys.length !== schema.required.length || keys.some((k) => !schema.required.includes(k))) out.push(`${path}: nicht alle Properties in required`);
    for (const [k, s] of Object.entries(schema.properties)) out.push(...strictProblems(s, `${path}.${k}`));
  }
  return out;
}

/** Properties typed with anyOf (nullable fields), counted like the API's strict-mode limit on union parameters. */
export function unionCount(schema: Schema): number {
  if ('anyOf' in schema) return 1 + schema.anyOf.reduce((n, s) => n + unionCount(s), 0);
  if (schema.type === 'array') return unionCount(schema.items);
  if (schema.type === 'object') return Object.values(schema.properties).reduce((n, s) => n + unionCount(s), 0);
  return 0;
}
