import { selectEventSchema, type AsyncApiSchema } from './selectEventSchema';
import { parse, stringify } from 'yaml';
import { AsyncApiSpecification, type AsyncApiDocument } from './AsyncApiSpecification';
import { InvalidAsyncApiSpecification } from './InvalidAsyncApiSpecification';
import { AsyncApiMigrationFactory } from './migrate/AsyncApiMigrationFactory';
import type { MigrationAction } from './migrate/AsyncApiMigration';

export type SpecificationFormat = 'json' | 'yaml';

export interface MigratedAsyncApiText {
  document: AsyncApiDocument;
  content: string;
  format: SpecificationFormat;
}

function requireInput(input: string): string {
  if (input.trim().length === 0) {
    throw new InvalidAsyncApiSpecification(
      'Provide an AsyncAPI specification before starting the migration.',
      'EMPTY_INPUT',
    );
  }

  return input;
}

export function parseAsyncApi(input: string | object): AsyncApiDocument {
  let value: unknown = input;

  if (typeof input === 'string') {
    requireInput(input);

    try {
      value = JSON.parse(input);
    } catch {
      try {
        value = parse(input);
      } catch (error) {
        throw new InvalidAsyncApiSpecification(
          'The input does not contain valid JSON or YAML.',
          'INVALID_SYNTAX',
          { cause: error },
        );
      }
    }
  }

  return new AsyncApiSpecification(value).toDocument();
}

export function migrateAsyncApi(
  input: string | object,
  action: MigrationAction,
  eventKey?: undefined,
): AsyncApiDocument;
export function migrateAsyncApi(
  input: string | object,
  action: MigrationAction,
  eventKey: string,
): AsyncApiSchema;
export function migrateAsyncApi(
  input: string | object,
  action: MigrationAction,
  eventKey?: string,
): AsyncApiDocument | AsyncApiSchema;
export function migrateAsyncApi(
  input: string | object,
  action: MigrationAction,
  eventKey?: string,
): AsyncApiDocument | AsyncApiSchema {
  const source = parseAsyncApi(input);
  const document = new AsyncApiMigrationFactory().create(action).migrate(source);
  return eventKey === undefined ? document : selectEventSchema(document, eventKey);
}

export interface MigratedEventSchemaText {
  schema: AsyncApiSchema;
  asyncapi: string;
  content: string;
  format: SpecificationFormat;
}

export function migrateAsyncApiText(
  input: string,
  action: MigrationAction,
  format?: SpecificationFormat,
  eventKey?: undefined,
): MigratedAsyncApiText;
export function migrateAsyncApiText(
  input: string,
  action: MigrationAction,
  format: SpecificationFormat | undefined,
  eventKey: string,
): MigratedEventSchemaText;
export function migrateAsyncApiText(
  input: string,
  action: MigrationAction,
  format?: SpecificationFormat,
  eventKey?: string,
): MigratedAsyncApiText | MigratedEventSchemaText;
export function migrateAsyncApiText(
  input: string,
  action: MigrationAction,
  format: SpecificationFormat = detectSpecificationFormat(input),
  eventKey?: string,
): MigratedAsyncApiText | MigratedEventSchemaText {
  const document = migrateAsyncApi(input, action);
  if (eventKey !== undefined) {
    const schema = selectEventSchema(document, eventKey);
    return {
      schema,
      asyncapi: document.asyncapi,
      content: serializeAsyncApi(schema, format),
      format,
    };
  }
  return {
    document,
    content: serializeAsyncApi(document, format),
    format,
  };
}

export function serializeAsyncApi(
  document: AsyncApiDocument | AsyncApiSchema,
  format: SpecificationFormat,
): string {
  return format === 'json'
    ? `${JSON.stringify(document, null, 2)}\n`
    : stringify(document, { indent: 2, lineWidth: 0 });
}

export function detectSpecificationFormat(input: string): SpecificationFormat {
  const trimmed = input.trimStart();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
  return 'yaml';
}
