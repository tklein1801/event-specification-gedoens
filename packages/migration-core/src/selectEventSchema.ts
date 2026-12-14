import type { AsyncApiDocument } from './AsyncApiSpecification';
import { InvalidAsyncApiSpecification } from './InvalidAsyncApiSpecification';
import { AsyncApiDocumentNavigator } from './migrate/AsyncApiDocumentNavigator';

export type AsyncApiSchema = Record<string, unknown> | boolean;

export function selectEventSchema(document: AsyncApiDocument, eventKey: string): AsyncApiSchema {
  if (!eventKey.trim()) {
    throw new InvalidAsyncApiSpecification('The event key must not be blank.', 'INVALID_EVENT_KEY');
  }

  const schemas = document.components?.schemas;
  if (!schemas || !Object.hasOwn(schemas, eventKey)) {
    throw new InvalidAsyncApiSpecification(
      `Event schema '${eventKey}' was not found in the migrated AsyncAPI specification.`,
      'EVENT_SCHEMA_NOT_FOUND',
    );
  }

  const schema = new AsyncApiDocumentNavigator(document).resolveSchemaReferences(schemas[eventKey]);
  if (typeof schema !== 'boolean' && !AsyncApiDocumentNavigator.isObject(schema)) {
    throw new InvalidAsyncApiSpecification(`Invalid schema for event key '${eventKey}'.`);
  }
  return schema;
}
