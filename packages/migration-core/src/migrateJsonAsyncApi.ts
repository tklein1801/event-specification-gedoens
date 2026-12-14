import { selectEventSchema, type AsyncApiSchema } from './selectEventSchema';
import { AsyncApiSpecification, type AsyncApiDocument } from './AsyncApiSpecification';
import { InvalidAsyncApiSpecification } from './InvalidAsyncApiSpecification';
import { AsyncApiMigrationFactory } from './migrate/AsyncApiMigrationFactory';
import type { MigrationAction } from './migrate/AsyncApiMigration';

export function parseJsonAsyncApi(input: string): AsyncApiDocument {
  if (input.trim().length === 0) {
    throw new InvalidAsyncApiSpecification(
      'Provide an AsyncAPI specification before starting the migration.',
      'EMPTY_INPUT',
    );
  }

  let value: unknown;
  try {
    value = JSON.parse(input);
  } catch (error) {
    throw new InvalidAsyncApiSpecification(
      'The input does not contain valid JSON.',
      'INVALID_SYNTAX',
      { cause: error },
    );
  }

  return new AsyncApiSpecification(value).toDocument();
}

export function migrateJsonAsyncApi(
  input: string,
  action: MigrationAction,
  eventKey?: undefined,
): AsyncApiDocument;
export function migrateJsonAsyncApi(
  input: string,
  action: MigrationAction,
  eventKey: string,
): AsyncApiSchema;
export function migrateJsonAsyncApi(
  input: string,
  action: MigrationAction,
  eventKey?: string,
): AsyncApiDocument | AsyncApiSchema;
export function migrateJsonAsyncApi(
  input: string,
  action: MigrationAction,
  eventKey?: string,
): AsyncApiDocument | AsyncApiSchema {
  const source = parseJsonAsyncApi(input);
  const document = new AsyncApiMigrationFactory().create(action).migrate(source);
  return eventKey === undefined ? document : selectEventSchema(document, eventKey);
}
