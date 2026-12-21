export type Environment = Readonly<Record<string, string | undefined>>;

export type DatabaseConfiguration = {
    url: string;
    authToken?: string;
};

export type AuthConfiguration = {
    secret: string;
    googleClientId: string;
    googleClientSecret: string;
};
