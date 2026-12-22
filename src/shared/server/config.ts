import 'server-only';

import {
    parseAuthConfiguration,
    parseCronSecret,
    parseDatabaseConfiguration,
} from './configuration';

export const getDatabaseConfiguration = () =>
    parseDatabaseConfiguration(process.env);

export const getAuthConfiguration = () => parseAuthConfiguration(process.env);

export const getCronSecret = () => parseCronSecret(process.env);
