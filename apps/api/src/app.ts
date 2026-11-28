import Fastify from 'fastify';
import {
  reviewIdPattern,
  reviewStatuses,
  reviewTitleLimit,
  type ReviewEdit,
} from '@portfolio/shared/review-records';
import { openReviewDatabase } from './review-database.ts';
import { reviewRecords } from './review-records.ts';

const idSchema = { type: 'string', pattern: reviewIdPattern, minLength: 7, maxLength: 7 };
const recordSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'title', 'status', 'version'],
  properties: {
    id: idSchema,
    title: { type: 'string', minLength: 1, maxLength: reviewTitleLimit },
    status: { type: 'string', enum: reviewStatuses },
    version: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
  },
};
const noQuery = { type: 'object', additionalProperties: false, properties: {} };
const recordParams = {
  type: 'object',
  required: ['id'],
  properties: { id: idSchema },
};
const recordResponse = {
  type: 'object',
  required: ['synthetic', 'record'],
  properties: { synthetic: { type: 'boolean' }, record: recordSchema },
};
const messageResponse = {
  type: 'object',
  required: ['message'],
  properties: { message: { type: 'string' } },
};

export function createReviewApp(databasePath: string) {
  const app = Fastify({
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
    routerOptions: { maxParamLength: 100 },
  });
  const database = openReviewDatabase(databasePath);
  try {
    const records = reviewRecords(database);
    app.addHook('onClose', async () => database.close());
    app.addHook('onRequest', async (_request, reply) => {
      reply.header('Cache-Control', 'no-store');
    });

    app.get(
      '/api/review-records',
      {
        schema: {
          querystring: noQuery,
          response: {
            200: {
              type: 'object',
              required: ['synthetic', 'records'],
              properties: {
                synthetic: { type: 'boolean' },
                records: { type: 'array', items: recordSchema },
              },
            },
          },
        },
      },
      async () => ({ synthetic: true, records: records.list() }),
    );

    app.get<{ Params: { id: string } }>(
      '/api/review-records/:id',
      {
        schema: {
          querystring: noQuery,
          params: recordParams,
          response: { 200: recordResponse, 404: messageResponse },
        },
      },
      async (request, reply) => {
        const record = records.find(request.params.id);
        if (!record) return reply.code(404).send({ message: 'Review record not found.' });
        return { synthetic: true, record };
      },
    );

    app.patch<{ Params: { id: string }; Body: ReviewEdit }>(
      '/api/review-records/:id',
      {
        bodyLimit: 1024,
        onRequest: async (request, reply) => {
          const { host, origin } = request.headers;
          if (
            request.raw.socket.remoteAddress !== '127.0.0.1' ||
            !host ||
            !/^127\.0\.0\.1:[0-9]{1,5}$/.test(host) ||
            (origin !== undefined && origin !== `http://${host}`)
          ) {
            return reply.code(403).send({ message: 'Review edits require a loopback client.' });
          }
          const contentType = request.headers['content-type']?.split(';', 1)[0]?.trim();
          if (contentType?.toLowerCase() !== 'application/json') {
            return reply.code(415).send({ message: 'Review edits require application/json.' });
          }
        },
        schema: {
          querystring: noQuery,
          params: recordParams,
          body: {
            type: 'object',
            additionalProperties: false,
            required: ['status', 'version'],
            properties: {
              status: { type: 'string', enum: reviewStatuses },
              version: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER - 1 },
            },
          },
          response: {
            200: recordResponse,
            403: messageResponse,
            404: messageResponse,
            409: recordResponse,
            415: messageResponse,
          },
        },
      },
      async (request, reply) => {
        const { id } = request.params;
        const saved = records.update(id, request.body);
        if (saved) return { synthetic: true, record: saved };
        const current = records.find(id);
        if (!current) return reply.code(404).send({ message: 'Review record not found.' });
        return reply.code(409).send({ synthetic: true, record: current });
      },
    );
    return app;
  } catch (error) {
    database.close();
    throw error;
  }
}
