import Fastify from 'fastify';
import {
  reviewIdPattern,
  reviewStatuses,
  reviewTitleLimit,
} from '@portfolio/shared/review-records';
import { openReviewDatabase } from './review-database.ts';
import { reviewRecords } from './review-records.ts';

const idSchema = { type: 'string', pattern: reviewIdPattern, minLength: 7, maxLength: 7 };
const recordSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'title', 'status'],
  properties: {
    id: idSchema,
    title: { type: 'string', minLength: 1, maxLength: reviewTitleLimit },
    status: { type: 'string', enum: reviewStatuses },
  },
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
          querystring: { type: 'object', additionalProperties: false, properties: {} },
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
          querystring: { type: 'object', additionalProperties: false, properties: {} },
          params: {
            type: 'object',
            required: ['id'],
            properties: { id: idSchema },
          },
          response: {
            200: {
              type: 'object',
              required: ['synthetic', 'record'],
              properties: { synthetic: { type: 'boolean' }, record: recordSchema },
            },
            404: {
              type: 'object',
              required: ['message'],
              properties: { message: { type: 'string' } },
            },
          },
        },
      },
      async (request, reply) => {
        const record = records.find(request.params.id);
        if (!record) return reply.code(404).send({ message: 'Review record not found.' });
        return { synthetic: true, record };
      },
    );
    return app;
  } catch (error) {
    database.close();
    throw error;
  }
}
