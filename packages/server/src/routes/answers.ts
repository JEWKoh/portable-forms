import type { FastifyInstance } from 'fastify';
import { answerLabels, ID_PATTERN, validateAnswer, type Form, type Problem, type Store, type Version } from '@portable-forms/core';
import { fromCore, HttpProblem } from '../problem.js';
import { idParam, isRecord, pageQuery, readForm, requireForm, sameContent, versionId, type Doc } from '../records.js';
import type { Context } from './forms.js';

const INPUT_KEYS = new Set(['id', 'version', 'values']);

interface Input {
  id: string;
  version: number;
  values: unknown;
}

/** The envelope of an answer. The values are checked later, against the version, by the core. */
function inputOf(body: unknown): Input {
  if (!isRecord(body)) throw new HttpProblem('E_BAD_REQUEST', 'Send the answer as a JSON object.');
  const problems: Problem[] = [];
  const add = (path: string, rule: string, message: string): void => void problems.push({ path, rule, message });
  for (const key of Object.keys(body)) if (!INPUT_KEYS.has(key)) add(key, 'additionalProperties', 'This property is not part of an answer.');
  const { id, version, values } = body;
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) add('id', 'pattern', 'The answer id must be 8 to 64 letters, digits, - or _.');
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) add('version', 'integer', 'The version must be a whole number, 1 or more.');
  if (values === undefined) add('values', 'required', 'The answer needs values.');
  if (problems.length > 0) throw fromCore('E_VALIDATION', problems);
  return { id: id as string, version: version as number, values };
}

function answerOf(doc: unknown): Doc {
  return isRecord(doc) ? doc : {};
}

/** The stored answer when the same id, form, version and content come again, otherwise nothing. */
async function replayOf(store: Store, formId: string, input: Input): Promise<Doc | undefined> {
  const existing = await store.get('answers', input.id);
  if (existing?.formId !== formId) return undefined;
  const stored = answerOf(existing.doc);
  if (stored['version'] !== input.version) return undefined;
  const version = await store.get('versions', versionId(formId, input.version));
  if (!version) return undefined;
  const checked = validateAnswer(version.doc as Version, input.values, { hidden: 'refuse' });
  return checked.ok && sameContent(stored['values'], checked.value) ? stored : undefined;
}

export function registerAnswerRoutes(app: FastifyInstance, { store, now }: Context): void {
  app.get('/api/forms/:formId/answers', async (request) => {
    const formId = idParam((request.params as Doc)['formId'], 'form');
    const query = pageQuery(request.query);
    await requireForm(store, formId);
    const page = await store.list('answers', { ...query, formId });
    const forms = new Map<number, Form | undefined>();
    const items: Doc[] = [];
    for (const record of page.items) {
      const answer = answerOf(record.doc);
      const version = typeof answer['version'] === 'number' ? answer['version'] : 0;
      if (!forms.has(version)) {
        const stored = await store.get('versions', versionId(formId, version));
        forms.set(version, stored ? (stored.doc as Version).form : undefined);
      }
      const form = forms.get(version);
      const values = isRecord(answer['values']) ? (answer['values'] as Record<string, string | string[]>) : {};
      items.push(form ? { ...answer, labels: answerLabels(form, values) } : answer);
    }
    return { items, nextCursor: page.nextCursor ?? null };
  });

  app.delete('/api/forms/:formId/answers/:answerId', async (request, reply) => {
    const params = request.params as Doc;
    const formId = idParam(params['formId'], 'form');
    const answerId = idParam(params['answerId'], 'answer');
    const record = await store.get('answers', answerId);
    if (record?.formId !== formId) throw new HttpProblem('E_NOT_FOUND', 'There is no such answer.');
    await store.delete('answers', answerId);
    return reply.code(204).send();
  });

  app.get('/api/public/forms/:formId', async (request) => {
    const formId = idParam((request.params as Doc)['formId'], 'form');
    const form = readForm(await requireForm(store, formId));
    if (form.publishedVersion === undefined) throw new HttpProblem('E_FORM_NOT_PUBLISHED', 'This form is not published yet.');
    const record = await store.get('versions', versionId(formId, form.publishedVersion));
    const version = record?.doc as Version | undefined;
    if (!version) throw new HttpProblem('E_NOT_FOUND', 'There is no such version.');
    return { formId, version: version.version, status: form.status === 'closed' ? 'closed' : 'published', form: version.form, answerSchema: version.answerSchema };
  });

  app.post('/api/public/forms/:formId/answers', async (request, reply) => {
    const formId = idParam((request.params as Doc)['formId'], 'form');
    const input = inputOf(request.body);
    const form = readForm(await requireForm(store, formId));
    // A stored answer with this id and the same content is returned even when the form has closed since (F-FIL-04).
    const replay = await replayOf(store, formId, input);
    if (replay) return reply.code(200).send(replay);
    if (form.status === 'closed') throw new HttpProblem('E_FORM_CLOSED', 'This form takes no more answers.');
    if (form.publishedVersion === undefined) throw new HttpProblem('E_FORM_NOT_PUBLISHED', 'This form is not published yet.');
    const record = input.version > form.publishedVersion ? undefined : await store.get('versions', versionId(formId, input.version));
    if (!record) throw new HttpProblem('E_NOT_FOUND', 'There is no such version.');
    const checked = validateAnswer(record.doc as Version, input.values, { hidden: 'refuse' });
    if (!checked.ok) throw fromCore(checked.code, checked.problems);
    const doc = { id: input.id, formId, version: input.version, submittedAt: now().toISOString(), values: checked.value };
    const made = await store.create('answers', { id: input.id, formId, doc });
    if (made.created) {
      // The form may have been deleted since the first check. Then the answer must not stay.
      if (!(await store.get('forms', formId))) {
        await store.delete('answers', input.id);
        throw new HttpProblem('E_NOT_FOUND', 'There is no such form.');
      }
      return reply.code(201).send(made.record.doc);
    }
    const stored = answerOf(made.record.doc);
    if (made.record.formId !== formId || stored['version'] !== input.version || !sameContent(stored['values'], checked.value)) {
      throw new HttpProblem('E_CONFLICT', 'An answer with this id exists with other content.');
    }
    return reply.code(200).send(stored);
  });
}
