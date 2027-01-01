import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Validator } from '@cfworker/json-schema';
import { parse } from 'yaml';
import type { Reply } from './app.js';

type Json = Record<string, unknown>;

const spec = parse(readFileSync(resolve(import.meta.dirname, '../../../../openapi.yaml'), 'utf8')) as Json;

interface Operation {
  id: string;
  method: string;
  pattern: RegExp;
  template: string;
  responses: Json;
}

const METHODS = ['get', 'put', 'post', 'delete'];

/** Operations of the contract that are marked `x-planned`: written first, not served yet. They are listed apart, never skipped silently. */
export const planned: { id: string; method: string; path: string }[] = [];

function toOperations(): Operation[] {
  const out: Operation[] = [];
  for (const [template, item] of Object.entries(spec['paths'] as Json)) {
    for (const method of METHODS) {
      const op = (item as Json)[method] as Json | undefined;
      if (!op) continue;
      if (op['x-planned'] !== undefined) {
        planned.push({ id: String(op['operationId']), method: method.toUpperCase(), path: template.replace(/\{[^}]+\}/g, 'aaaaaaaa') });
        continue;
      }
      const pattern = new RegExp(`^${template.replace(/\{[^}]+\}/g, '[^/?]+')}$`);
      out.push({ id: String(op['operationId']), method: method.toUpperCase(), pattern, template, responses: op['responses'] as Json });
    }
  }
  return out;
}

export const operations = toOperations();

/** What each call was matched with, so a test can check that every operation was seen. */
export const seen = new Set<string>();

function find(method: string, path: string): Operation | undefined {
  return operations.find((o) => o.method === method && o.pattern.test(path));
}

function resolveRef(ref: string): Json {
  let node: unknown = spec;
  for (const part of ref.replace(/^#\//, '').split('/')) node = (node as Json)[part];
  return node as Json;
}

/** Checks a reply of the server against openapi.yaml: the status is listed, the body and the ETag match. Returns the problems found. */
export function checkAgainstSpec(method: string, url: string, reply: Reply): string[] {
  const path = url.split('?')[0] ?? url;
  const op = find(method === 'HEAD' ? 'GET' : method, path);
  const errors: string[] = [];
  // An address the contract does not know can only answer with the problem shape.
  const responses = op?.responses ?? { default: { $ref: '#/components/responses/Problem' } };
  let response = responses[String(reply.status)] as Json | undefined;
  if (response) seen.add(`${op?.id ?? 'unknown'} ${reply.status}`);
  else {
    response = responses['default'] as Json | undefined;
    if (response) seen.add(`${op?.id ?? 'unknown'} default`);
  }
  if (!response) return [`${method} ${path}: status ${reply.status} is not in the contract`];
  if ('$ref' in response) response = resolveRef(String(response['$ref']));
  const headers = (response['headers'] ?? {}) as Json;
  for (const [name, def] of Object.entries(headers)) {
    const value = reply.headers[name.toLowerCase()];
    const schema = ('$ref' in (def as Json) ? resolveRef(String((def as Json)['$ref'])) : (def as Json))['schema'] as Json;
    if (typeof value !== 'string') errors.push(`header ${name} is missing`);
    else if (!new Validator({ ...schema }, '2020-12', false).validate(value).valid) errors.push(`header ${name} is "${value}"`);
  }
  const content = response['content'] as Json | undefined;
  if (!content) {
    if (reply.text !== '') errors.push('the contract has no body here, but the reply has one');
    return errors;
  }
  const type = reply.type.split(';')[0]?.trim() ?? '';
  const media = content[type] as Json | undefined;
  if (!media) return [...errors, `content type ${type} is not in the contract`];
  const result = new Validator({ components: spec['components'], ...(media['schema'] as Json) }, '2020-12', false).validate(reply.body);
  if (!result.valid) errors.push(...result.errors.filter((e) => !['allOf', 'oneOf', 'anyOf', 'properties', 'items', 'additionalProperties'].includes(e.keyword)).map((e) => `${e.instanceLocation}: ${e.error}`));
  return errors;
}
