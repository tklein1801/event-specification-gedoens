import {
  migrateAsyncApiText,
  type MigrationAction,
  type SpecificationFormat,
} from '@event-specification-gedoens/migration-core';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { err, ok } from './helpers';
import { z } from 'zod';

export function registerMigrationTools(server: McpServer): void {
  server.registerTool(
    'stringify_json_schema',
    {
      description: 'Stringify a JSON schema',
      inputSchema: {
        content: z.record(z.string(), z.unknown()).describe('The JSON schema to stringify.'),
      },
    },
    async ({ content }) => {
      try {
        const stringifiedContent = JSON.stringify(content, null, 2);

        return ok({ content: stringifiedContent });
      } catch (error) {
        return err(error);
      }
    },
  );

  server.registerTool(
    'migrate_asyncapi',
    {
      description:
        'Migrate an AsyncAPI specification between structured and unstructured CloudEvents, optionally returning one self-contained schema.',
      inputSchema: {
        content: z.string().min(1).describe('The AsyncAPI specification as YAML or JSON.'),
        action: z.enum(['to-structured', 'to-unstructured']).describe('The migration direction.'),
        eventKey: z
          .string()
          .optional()
          .describe(
            'Exact key in components.schemas after migration. Omit for the complete specification.',
          ),
        format: z
          .enum(['yaml', 'json'])
          .optional()
          .describe('The output format. Defaults to the input format.'),
      },
    },
    async ({ content, action, format, eventKey }) => {
      try {
        const result = migrateAsyncApiText(
          content,
          action as MigrationAction,
          format as SpecificationFormat | undefined,
          eventKey,
        );

        return ok({
          content: result.content,
          format: result.format,
          action,
          asyncapi: 'document' in result ? result.document.asyncapi : result.asyncapi,
          eventKey,
        });
      } catch (error) {
        return err(error);
      }
    },
  );
}
