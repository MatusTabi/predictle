// Temporary legacy facade; canonical server configuration lives under src/shared.
import 'server-only';

export {
    getAuthConfiguration,
    getCronSecret,
    getDatabaseConfiguration,
} from '@/shared/server/config';
