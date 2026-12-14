import { describe, expect, it } from 'vitest';
import {
  InvalidAsyncApiSpecification,
  migrateAsyncApi,
  migrateAsyncApiText,
  migrateJsonAsyncApi,
  parseAsyncApi,
  parseJsonAsyncApi,
} from '../src';

describe('migration-core public API', () => {
  it('accepts a JSON string and returns a migrated document', () => {
    const result = migrateAsyncApi('{"asyncapi":"2.6.0"}', 'to-structured');
    expect(result.asyncapi).toBe('3.0.0');
  });

  it('keeps the last value when a JSON object contains duplicate schema keys', () => {
    const source = `{
      "asyncapi": "2.6.0",
      "components": {
        "schemas": {
          "Order": { "type": "string" },
          "Order": { "type": "object" }
        }
      }
    }`;

    expect(parseJsonAsyncApi(source).components?.schemas).toEqual({
      Order: { type: 'object' },
    });
    expect(migrateJsonAsyncApi(source, 'to-structured').asyncapi).toBe('3.0.0');
  });

  it('accepts a YAML string and returns formatted YAML', () => {
    const result = migrateAsyncApiText(
      'asyncapi: 2.6.0\ninfo:\n  title: Orders\n  version: 1.0.0\n',
      'to-structured',
    );

    expect(result.format).toBe('yaml');
    expect(result.content).toContain('asyncapi: 3.0.0');
    expect(parseAsyncApi(result.content)).toMatchObject({ asyncapi: '3.0.0' });
  });

  it('accepts an object without mutating it', () => {
    const source = { asyncapi: '2.6.0', channels: {} };
    const result = migrateAsyncApi(source, 'to-structured');

    expect(result).not.toBe(source);
    expect(source.asyncapi).toBe('2.6.0');
  });

  it.each([
    ['', 'EMPTY_INPUT'],
    ['asyncapi: [', 'INVALID_SYNTAX'],
    ['title: Missing version', 'INVALID_DOCUMENT'],
  ])('reports invalid input %# with a stable code', (input, code) => {
    try {
      migrateAsyncApi(input, 'to-structured');
      throw new Error('Expected migration to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidAsyncApiSpecification);
      expect((error as InvalidAsyncApiSpecification).code).toBe(code);
    }
  });
});

describe('event schema selection', () => {
  const source = {
    asyncapi: '2.6.0',
    components: {
      messages: {
        OrderCreated: { payload: { $ref: '#/components/schemas/Order' } },
        Other: { payload: { type: 'string' } },
      },
      schemas: {
        Order: {
          type: 'object',
          properties: { customer: { $ref: '#/components/schemas/Customer' } },
        },
        Customer: { type: 'object', properties: { age: { type: 'integer' } } },
      },
    },
  };
  const json = JSON.stringify(source);

  it('selects the migrated envelope by schema key across all entry points', () => {
    const schema = migrateAsyncApi(source, 'to-structured', 'Order');
    expect(schema).toMatchObject({
      required: expect.arrayContaining(['specversion', 'data']),
      properties: { data: { properties: { customer: source.components.schemas.Customer } } },
    });
    expect(schema).not.toHaveProperty('components');
    expect(migrateJsonAsyncApi(json, 'to-structured', 'Order')).toEqual(schema);
    const result = migrateAsyncApiText(json, 'to-structured', undefined, 'Order');
    expect(result).toEqual({
      schema,
      content: expect.any(String),
      asyncapi: '3.0.0',
      format: 'json',
    });
    expect(JSON.parse(result.content)).toEqual(schema);
    expect(JSON.stringify(source)).toBe(json);
  });

  it('expands newly generated nested schemas against the target document', () => {
    const structured = migrateAsyncApi(source, 'to-structured');
    const result = migrateAsyncApiText(
      JSON.stringify(structured),
      'to-unstructured',
      'yaml',
      'Order',
    );
    expect(result.schema).toEqual({
      type: 'object',
      properties: {
        customer: { type: 'object', properties: { age: { type: 'integer', format: 'int64' } } },
      },
    });
    expect(result.content).toContain('format: int64');
    expect(result.content).not.toContain('$ref');
    expect(result.asyncapi).toBe('2.0.0');
  });

  it.each(['OrderCreated', 'order', 'Customer', 'toString', ' Order'])(
    'rejects absent output key %s',
    (key) => {
      expect(() => migrateAsyncApi(source, 'to-structured', key)).toThrow(
        expect.objectContaining({ code: 'EVENT_SCHEMA_NOT_FOUND' }),
      );
    },
  );

  it('rejects blank keys and missing schemas', () => {
    expect(() => migrateAsyncApi(source, 'to-structured', ' ')).toThrow(
      expect.objectContaining({ code: 'INVALID_EVENT_KEY' }),
    );
    expect(() => migrateAsyncApi({ asyncapi: '2.6.0' }, 'to-structured', 'Order')).toThrow(/Order/);
  });

  it.each(['#/components/schemas/Loop', '#/components/schemas/Missing', 'external.json'])(
    'rejects unresolved references %s',
    ($ref) => {
      const input = { asyncapi: '3.0.0', components: { schemas: { Loop: { $ref } } } };
      expect(() => migrateAsyncApi(input, 'to-unstructured', 'Loop')).toThrow(
        InvalidAsyncApiSpecification,
      );
    },
  );
});
