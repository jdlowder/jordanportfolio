import { createReviewApp } from './app.ts';
import { demoDatabasePath } from './review-database.ts';

const app = createReviewApp(demoDatabasePath);
try {
  const url = await app.listen({ host: '127.0.0.1', port: 4186 });
  console.log(`Synthetic review API listening at ${url}`);
} catch (error) {
  await app.close();
  throw error;
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
  });
}
