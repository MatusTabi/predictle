// Temporary legacy facade. Never import from client code or test fixtures.
import 'server-only';

export { db } from '@/shared/server/database';
export * from './schema';
