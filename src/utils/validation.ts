import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

/**
 * An invalid or unusable tool argument. Handlers throw this instead of a plain
 * Error so MCP clients get InvalidParams (-32602) instead of InternalError.
 */
export class ArgumentError extends McpError {
  constructor(message: string) {
    super(ErrorCode.InvalidParams, message);
  }
}

export function validateRequired(
  params: Record<string, any>,
  requiredFields: string[],
  allowEmptyFields: string[] = []
): void {
  const missingFields = requiredFields.filter(field =>
    params[field] === undefined ||
    params[field] === null ||
    (params[field] === '' && !allowEmptyFields.includes(field))
  );
  
  if (missingFields.length > 0) {
    throw new ArgumentError(`Missing required parameters: ${missingFields.join(', ')}`);
  }
}

export function validateEnum<T extends string>(
  value: string | undefined, 
  validValues: readonly T[], 
  fieldName: string
): T | undefined {
  if (!value) return undefined;
  
  if (!validValues.includes(value as T)) {
    throw new ArgumentError(`Invalid ${fieldName}: ${value}. Valid values are: ${validValues.join(', ')}`);
  }
  
  return value as T;
}

export function sanitizeLimit(limit?: number, max = 200): number {
  if (limit === undefined || limit === null) return 100;
  const value = Number(limit);
  if (!Number.isFinite(value)) return 100;
  return Math.min(Math.max(Math.floor(value), 1), max);
}

export function buildFilterParams(filter: Record<string, any> = {}): Record<string, string> {
  const params: Record<string, string> = {};
  
  Object.entries(filter).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      if (Array.isArray(value)) {
        params[`filter[${key}]`] = value.join(',');
      } else {
        params[`filter[${key}]`] = String(value);
      }
    }
  });
  
  return params;
}

export function buildFieldParams(fields: Record<string, string[]> = {}): Record<string, string> {
  const params: Record<string, string> = {};
  
  Object.entries(fields).forEach(([key, value]) => {
    if (Array.isArray(value) && value.length > 0) {
      params[`fields[${key}]`] = value.join(',');
    }
  });
  
  return params;
}
