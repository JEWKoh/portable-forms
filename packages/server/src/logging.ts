import { LogController, type FastifyReply, type FastifyRequest } from 'fastify';

/**
 * One log line per request: method, route pattern, status and time. Never the URL with its query,
 * the headers or the body, because those can hold an answer (NF-SEC-05, SECURITY.md).
 */
export class RequestLog extends LogController {
  override incomingRequest(): void {
    // Nothing is logged when a request arrives.
  }

  override requestCompleted(_error: Error | null, request: FastifyRequest, reply: FastifyReply): void {
    request.log.info({ method: request.method, route: request.routeOptions.url ?? 'unmatched', status: reply.statusCode, ms: Math.round(reply.elapsedTime) }, 'request');
  }
}
