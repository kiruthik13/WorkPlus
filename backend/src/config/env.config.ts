export interface AppEnvConfig {
  nodeEnv: string;
  port: number;
  apiPrefix: string;
  databaseUrl: string;
  databaseSsl: boolean;
  databaseSslRejectUnauthorized: boolean;
  databaseSslCaPath?: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  supabaseStorageBucket: string;
  intranetAllowedCidrs: string[];
  intranetEnforceCidr: boolean;
  serverIdentity: string;
  corsOrigin: string;
}

export function loadEnvConfig(): AppEnvConfig {
  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: Number(process.env.PORT ?? 3001),
    apiPrefix: process.env.API_PREFIX ?? 'api/v1',
    databaseUrl:
      process.env.DATABASE_URL ??
      'postgresql://workpulse_app:workpulse_dev@localhost:54322/postgres',
    databaseSsl: process.env.DATABASE_SSL === 'true',
    databaseSslRejectUnauthorized:
      process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
    databaseSslCaPath: process.env.DATABASE_SSL_CA_PATH?.trim() || undefined,
    supabaseUrl: process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    supabaseStorageBucket:
      process.env.SUPABASE_STORAGE_BUCKET ?? 'workpulse-attachments',
    intranetAllowedCidrs: (
      process.env.INTRANET_ALLOWED_CIDRS ??
      '10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,127.0.0.1/32,::1/128'
    )
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    intranetEnforceCidr: process.env.INTRANET_ENFORCE_CIDR === 'true',
    serverIdentity:
      process.env.WORKPULSE_SERVER_IDENTITY ?? 'workpulse-intranet-v1',
    corsOrigin: process.env.CORS_ORIGIN ?? '*',
  };
}
