import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { findUncleanText, type Store } from '@portable-forms/core';
import type { ServerConfig } from './config.js';
import { registerFiles, type StaticFiles } from './files.js';
import { registerHeaders, registerHostCheck, registerRateLimit } from './guards.js';
import { RequestLog } from './logging.js';
import { HttpProblem, PROBLEMS, problemBody, toProblem, type ProblemCode } from './problem.js';
import { registerAnswerRoutes } from './routes/answers.js';
import { registerFormRoutes } from './routes/forms.js';

export const BODY_LIMIT = 256 * 1024;

export interface AppOptions {
  store: Store;
  config: ServerConfig;
  /** The database step, shown by the health route. */
  step?: number;
  now?: () => Date;
  /** The built web files. Without them only the API answers. */
  files?: StaticFiles;
  /** Where log lines go. Default: standard output. */
  logStream?: { write(line: string): void };
}

/** The status of an error that Fastify raised itself (body too large, wrong media type, broken JSON). */
function codeOfFastifyError(error: FastifyError): ProblemCode {
  if (error.statusCode === 413) return 'E_BODY_TOO_LARGE';
  if (error.statusCode === 415) return 'E_UNSUPPORTED_MEDIA';
  if (error.statusCode !== undefined && error.statusCode >= 400 && error.statusCode < 500) return 'E_BAD_REQUEST';
  return 'E_INTERNAL';
}

export function createApp(options: AppOptions): FastifyInstance {
  const { store, config } = options;
  const now = options.now ?? ((): Date => new Date());
  const app = Fastify({
    logger: options.logStream ? { level: 'info', stream: options.logStream } : { level: 'info' },
    logController: new RequestLog(),
    bodyLimit: BODY_LIMIT,
  });

  // Only JSON is read. Fastify also reads text/plain by default.
  app.removeContentTypeParser('text/plain');

  registerHostCheck(app, config);
  registerHeaders(app);
  registerRateLimit(app, config, now);

  app.setErrorHandler((error, request, reply) => {
    const problem = error instanceof HttpProblem || !('statusCode' in (error as object)) ? toProblem(error) : new HttpProblem(codeOfFastifyError(error as FastifyError), PROBLEMS[codeOfFastifyError(error as FastifyError)].title);
    // Only the code is logged. An error message can hold a piece of an answer (NF-SEC-05).
    request.log.error({ code: problem.code }, 'request failed');
    void reply.code(PROBLEMS[problem.code].status).type('application/problem+json').send(problemBody(problem.code, problem.code === 'E_INTERNAL' ? 'The server could not finish this request.' : problem.message, problem.problems));
  });

  app.setNotFoundHandler((_request, reply) => {
    void reply.code(404).type('application/problem+json').send(problemBody('E_NOT_FOUND', 'There is nothing at this address.'));
  });

  // Characters that a database refuses are stopped before any handler (D-16).
  app.addHook('preHandler', (request, _reply, done) => {
    if (request.body !== undefined && findUncleanText(request.body) !== undefined) {
      done(new HttpProblem('E_BAD_REQUEST', 'The text holds characters that cannot be stored.', [{ path: findUncleanText(request.body) ?? '', rule: 'characters', message: 'The text holds characters that cannot be stored.' }]));
      return;
    }
    done();
  });

  app.get('/api/health', () => ({ status: 'ok', step: options.step ?? 0 }));
  registerFormRoutes(app, { store, now });
  registerAnswerRoutes(app, { store, now });
  if (options.files) registerFiles(app, options.files);
  return app;
}
