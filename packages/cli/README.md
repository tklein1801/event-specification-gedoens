# Event Specification Gedoens CLI

The CLI inspects JSON and YAML AsyncAPI specifications and migrates CloudEvents between AsyncAPI 2.x unstructured mode and AsyncAPI 3.x structured mode.

```sh
npx @tklein1801/esg-cli migrate to-structured asyncapi.yaml
npx @tklein1801/esg-cli migrate to-unstructured asyncapi.json
npx @tklein1801/esg-cli migrate to-structured asyncapi.yaml --event-key OrderCreated > order.yaml
```

With `--event-key`, the input file stays unchanged. The CLI prints only the selected schema to stdout in the file's format. Use the exact, case-sensitive key from `components.schemas` **after migration**. Local references are expanded. A blank or unknown key fails with exit code 1.

The package also installs the shorter `esg` and `event-schema-gedoens` aliases. See the [repository documentation](https://github.com/tklein1801/event-specification-gedoens) for all commands, migration rules, and development instructions.
