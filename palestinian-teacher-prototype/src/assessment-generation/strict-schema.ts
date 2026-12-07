/**
 * Offline structural conformance check for the JSON Schema subset sent to the
 * Responses API with `text.format.strict = true`.
 *
 * It inspects schema descriptors only: it never calls a provider, never reads
 * credentials and never validates response data. Every object node must follow
 * the strict Structured Outputs contract:
 *   type: "object" | ["object", "null"]
 *   additionalProperties: false
 *   properties: { ... }        (present, even when empty)
 *   required: [...]            (every declared property, and nothing else)
 */
export const strictSchemaAssertionVersion = "strict-schema-assertion-v1" as const;

export type StrictSchemaValidation = { ok: boolean; errors: string[] };

type SchemaNode = Record<string, unknown>;

function isRecord(value: unknown): value is SchemaNode {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isObjectNode(node: SchemaNode): boolean {
  return node.type === "object" || (Array.isArray(node.type) && node.type.includes("object"));
}

const unsupportedKeywords = [
  "if", "then", "else", "allOf", "not", "dependentRequired", "dependentSchemas",
] as const;

export function validateStrictResponseSchema(schema: unknown): StrictSchemaValidation {
  const errors: string[] = [];

  const visit = (node: unknown, path: string): void => {
    if (!isRecord(node)) {
      errors.push(`${path}: schema node must be an object`);
      return;
    }

    for (const keyword of unsupportedKeywords) {
      if (Object.hasOwn(node, keyword)) errors.push(`${path}: unsupported keyword ${keyword}`);
    }

    if (isObjectNode(node)) {
      if (!Object.hasOwn(node, "additionalProperties")) errors.push(`${path}: additionalProperties missing`);
      else if (node.additionalProperties !== false) errors.push(`${path}: additionalProperties must be false`);

      if (!isRecord(node.properties)) errors.push(`${path}: properties missing`);
      if (!Array.isArray(node.required)) errors.push(`${path}: required missing`);

      if (isRecord(node.properties) && Array.isArray(node.required)) {
        for (const key of Object.keys(node.properties)) {
          if (!node.required.includes(key)) errors.push(`${path}.required: missing declared property ${key}`);
        }
        for (const key of node.required) {
          if (typeof key !== "string") errors.push(`${path}.required: entries must be strings`);
          else if (!Object.hasOwn(node.properties, key)) errors.push(`${path}.required: undeclared property ${key}`);
        }
      }
    }

    if (isRecord(node.properties)) {
      for (const [key, child] of Object.entries(node.properties)) visit(child, `${path}.properties.${key}`);
    }
    if (Object.hasOwn(node, "items")) visit(node.items, `${path}.items`);
    for (const keyword of ["anyOf", "oneOf"] as const) {
      const branches = node[keyword];
      if (Array.isArray(branches)) branches.forEach((child, index) => visit(child, `${path}.${keyword}[${index}]`));
    }
  };

  visit(schema, "$");
  return { ok: errors.length === 0, errors };
}

export function assertStrictResponseSchema(schema: unknown): void {
  const result = validateStrictResponseSchema(schema);
  if (!result.ok) throw new Error(`Strict response schema conformance failed: ${result.errors.join("; ")}`);
}
