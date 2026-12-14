import { InvalidAsyncApiSpecification } from '../InvalidAsyncApiSpecification';
import type { AsyncApiDocument } from '../AsyncApiSpecification';

export type JsonObject = Record<string, unknown>;

export class AsyncApiDocumentNavigator {
  constructor(private readonly document: AsyncApiDocument) {}

  resolve(value: unknown): unknown {
    if (!AsyncApiDocumentNavigator.isObject(value) || typeof value.$ref !== 'string') {
      return value;
    }

    return this.resolveReference(value.$ref);
  }

  resolveObject(value: unknown): JsonObject | undefined {
    const resolved = this.resolve(value);
    return AsyncApiDocumentNavigator.isObject(resolved) ? resolved : undefined;
  }

  resolveReference(reference: string): unknown {
    if (!reference.startsWith('#/')) return undefined;

    return reference
      .slice(2)
      .split('/')
      .map((segment) => AsyncApiDocumentNavigator.unescapePointerSegment(segment))
      .reduce<unknown>((current, segment) => {
        return AsyncApiDocumentNavigator.isObject(current) ? current[segment] : undefined;
      }, this.document);
  }

  resolveSchemaReferences(value: unknown, resolving = new Set<string>()): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.resolveSchemaReferences(item, resolving));
    }
    if (!AsyncApiDocumentNavigator.isObject(value)) return structuredClone(value);

    if (typeof value.$ref === 'string') {
      if (!value.$ref.startsWith('#/')) {
        throw new InvalidAsyncApiSpecification(
          `Schema reference '${value.$ref}' cannot be resolved locally.`,
        );
      }
      if (resolving.has(value.$ref)) {
        throw new InvalidAsyncApiSpecification(
          `Circular schema reference '${value.$ref}' cannot be fully resolved.`,
        );
      }
      const resolved = this.resolve(value);
      if (resolved === undefined) {
        throw new InvalidAsyncApiSpecification(
          `Schema reference '${value.$ref}' cannot be resolved.`,
        );
      }

      const nextResolving = new Set(resolving).add(value.$ref);
      const siblings = AsyncApiDocumentNavigator.omit(value, ['$ref']);
      const resolvedValue = this.resolveSchemaReferences(resolved, nextResolving);
      return AsyncApiDocumentNavigator.isObject(resolvedValue)
        ? {
            ...resolvedValue,
            ...(this.resolveSchemaReferences(siblings, nextResolving) as JsonObject),
          }
        : resolvedValue;
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [
        key,
        this.resolveSchemaReferences(child, resolving),
      ]),
    );
  }

  static referenceName(reference: string): string | undefined {
    const segment = reference.split('/').at(-1);
    return segment === undefined
      ? undefined
      : AsyncApiDocumentNavigator.unescapePointerSegment(segment);
  }

  static pointer(...segments: string[]): string {
    return `#/${segments.map((segment) => AsyncApiDocumentNavigator.escapePointerSegment(segment)).join('/')}`;
  }

  static isObject(value: unknown): value is JsonObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  static omit(value: JsonObject, keys: readonly string[]): JsonObject {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
  }

  private static escapePointerSegment(segment: string): string {
    return segment.replaceAll('~', '~0').replaceAll('/', '~1');
  }

  private static unescapePointerSegment(segment: string): string {
    return decodeURIComponent(segment).replaceAll('~1', '/').replaceAll('~0', '~');
  }
}
