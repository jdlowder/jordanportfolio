import { demoDatabasePath, migrateReviewDatabase, seedReviewDatabase } from './review-database.ts';

switch (process.argv[2]) {
  case 'migrate':
    migrateReviewDatabase(demoDatabasePath);
    console.log('Review database schema is ready.');
    break;
  case 'seed':
    seedReviewDatabase(demoDatabasePath);
    console.log('Synthetic review records are ready.');
    break;
  default:
    throw new Error('Use npm run migrate:api or npm run seed:api.');
}
