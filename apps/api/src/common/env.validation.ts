export interface EnvConfig {
  NODE_ENV: 'development' | 'test' | 'production';
  LOG_LEVEL: string;
  DATABASE_URL: string;
  DIRECT_DATABASE_URL?: string;
  API_PORT: number;
  WEB_URL: string;
  CORS_ORIGINS: string;
  SWAGGER_ENABLED: string;
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL: string;
  REFRESH_TOKEN_TTL_DAYS: number;
  COOKIE_SECURE: string;
  COOKIE_SAME_SITE: 'lax' | 'strict' | 'none';
  COOKIE_DOMAIN?: string;
  BCRYPT_ROUNDS: number;
  PASSWORD_RESET_TTL_MINUTES: number;
  INVITATION_TTL_DAYS: number;
  THROTTLE_TTL_MS: number;
  THROTTLE_LIMIT: number;
  AUTH_THROTTLE_LIMIT: number;
  EMAIL_PROVIDER: 'smtp' | 'memory';
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_SECURE: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  EMAIL_FROM: string;
}

export function validateEnv(raw: Record<string, unknown>): EnvConfig {
  const getString = (key: string, fallback?: string): string => {
    const val = raw[key];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing required environment variable: ${key}`);
  };

  const getInt = (key: string, fallback: number): number => {
    const val = raw[key];
    if (val === undefined || val === null || val === '') return fallback;
    const parsed = Number.parseInt(String(val), 10);
    if (Number.isNaN(parsed)) {
      throw new Error(`Environment variable ${key} must be a valid integer`);
    }
    return parsed;
  };

  const nodeEnv = getString('NODE_ENV', 'development') as EnvConfig['NODE_ENV'];
  const jwtSecret = getString('JWT_ACCESS_SECRET');
  if (jwtSecret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET must be at least 32 characters long');
  }
  if (nodeEnv === 'production' && jwtSecret.includes('change_me')) {
    throw new Error('JWT_ACCESS_SECRET must be changed from placeholder value in production');
  }

  return {
    NODE_ENV: nodeEnv,
    LOG_LEVEL: getString('LOG_LEVEL', nodeEnv === 'test' ? 'silent' : 'info'),
    DATABASE_URL: getString('DATABASE_URL'),
    DIRECT_DATABASE_URL:
      typeof raw.DIRECT_DATABASE_URL === 'string' ? raw.DIRECT_DATABASE_URL : undefined,
    API_PORT: getInt('API_PORT', 3000),
    WEB_URL: getString('WEB_URL', 'http://localhost:4200'),
    CORS_ORIGINS: getString('CORS_ORIGINS', 'http://localhost:4200'),
    SWAGGER_ENABLED: getString('SWAGGER_ENABLED', nodeEnv === 'production' ? 'false' : 'true'),
    JWT_ACCESS_SECRET: jwtSecret,
    JWT_ACCESS_TTL: getString('JWT_ACCESS_TTL', '15m'),
    REFRESH_TOKEN_TTL_DAYS: getInt('REFRESH_TOKEN_TTL_DAYS', 30),
    COOKIE_SECURE: getString('COOKIE_SECURE', nodeEnv === 'production' ? 'true' : 'false'),
    COOKIE_SAME_SITE: getString('COOKIE_SAME_SITE', 'lax') as EnvConfig['COOKIE_SAME_SITE'],
    COOKIE_DOMAIN:
      typeof raw.COOKIE_DOMAIN === 'string' && raw.COOKIE_DOMAIN.trim()
        ? raw.COOKIE_DOMAIN.trim()
        : undefined,
    BCRYPT_ROUNDS: getInt('BCRYPT_ROUNDS', nodeEnv === 'test' ? 4 : 12),
    PASSWORD_RESET_TTL_MINUTES: getInt('PASSWORD_RESET_TTL_MINUTES', 30),
    INVITATION_TTL_DAYS: getInt('INVITATION_TTL_DAYS', 7),
    THROTTLE_TTL_MS: getInt('THROTTLE_TTL_MS', 60000),
    THROTTLE_LIMIT: getInt('THROTTLE_LIMIT', 120),
    AUTH_THROTTLE_LIMIT: getInt('AUTH_THROTTLE_LIMIT', 20),
    EMAIL_PROVIDER: getString(
      'EMAIL_PROVIDER',
      nodeEnv === 'test' ? 'memory' : 'smtp',
    ) as EnvConfig['EMAIL_PROVIDER'],
    SMTP_HOST: getString('SMTP_HOST', 'localhost'),
    SMTP_PORT: getInt('SMTP_PORT', 1025),
    SMTP_SECURE: getString('SMTP_SECURE', 'false'),
    SMTP_USER: typeof raw.SMTP_USER === 'string' ? raw.SMTP_USER : undefined,
    SMTP_PASS: typeof raw.SMTP_PASS === 'string' ? raw.SMTP_PASS : undefined,
    EMAIL_FROM: getString('EMAIL_FROM', 'no-reply@projectpilot.local'),
  };
}
