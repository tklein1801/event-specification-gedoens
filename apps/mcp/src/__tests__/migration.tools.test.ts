import { describe, expect, it } from 'vitest';
import { registerMigrationTools } from '../tools/migration.tools';

type ToolHandler = (input: Record<string, unknown>) => Promise<{
  isError?: boolean;
  content: Array<{ type: string; text: string }>;
}>;

function registeredHandlers(): Map<string, ToolHandler> {
  const handlers = new Map<string, ToolHandler>();
  const server = {
    registerTool(name: string, _config: unknown, handler: ToolHandler): void {
      handlers.set(name, handler);
    },
  };

  registerMigrationTools(server as never);
  return handlers;
}

describe('migrate_asyncapi MCP tool', () => {
  it('migrates YAML to structured AsyncAPI and returns formatted output', async () => {
    const handler = registeredHandlers().get('migrate_asyncapi');
    expect(handler).toBeDefined();

    const result = await handler!({
      content: 'asyncapi: 2.6.0\ninfo:\n  title: Orders\n  version: 1.0.0\n',
      action: 'to-structured',
    });

    expect(result.isError).toBeUndefined();
    const response = JSON.parse(result.content[0].text);
    expect(response.format).toBe('yaml');
    expect(response.asyncapi).toBe('3.0.0');
    expect(response.content).toContain('asyncapi: 3.0.0');
  });

  it('migrates JSON to unstructured AsyncAPI as JSON', async () => {
    const handler = registeredHandlers().get('migrate_asyncapi');
    expect(handler).toBeDefined();

    const result = await handler!({
      content: '{"asyncapi":"3.0.0","info":{"title":"Orders","version":"1.0.0"}}',
      action: 'to-unstructured',
      format: 'json',
    });

    const response = JSON.parse(result.content[0].text);
    expect(response.format).toBe('json');
    expect(response.asyncapi).toBe('2.0.0');
    expect(JSON.parse(response.content).asyncapi).toBe('2.0.0');
  });

  it('returns only the selected schema as content and keeps migration metadata', async () => {
    const handler = registeredHandlers().get('migrate_asyncapi')!;
    const result = await handler({
      content:
        'asyncapi: 2.6.0\ncomponents:\n  messages:\n    Order:\n      payload: {type: string}\n',
      action: 'to-structured',
      eventKey: 'Order',
      format: 'json',
    });
    const response = JSON.parse(result.content[0].text);
    expect(response).toMatchObject({
      eventKey: 'Order',
      asyncapi: '3.0.0',
      format: 'json',
      action: 'to-structured',
    });
    expect(JSON.parse(response.content)).toMatchObject({
      properties: { data: { type: 'string' } },
    });
    expect(JSON.parse(response.content)).not.toHaveProperty('asyncapi');
  });

  it('returns an MCP error for an unknown key', async () => {
    const result = await registeredHandlers().get('migrate_asyncapi')!({
      content: 'asyncapi: 2.6.0',
      action: 'to-structured',
      eventKey: 'Missing',
    });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Missing');
  });

  it('returns an MCP error for an invalid migration input', async () => {
    const handler = registeredHandlers().get('migrate_asyncapi');
    expect(handler).toBeDefined();

    const result = await handler!({
      content: 'asyncapi: 3.0.0\n',
      action: 'to-structured',
    });

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Error:');
  });
});
