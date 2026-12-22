export type RuntimeEnvironment = Record<string, string | undefined>;

const hasValue = (value: string | undefined): boolean =>
  typeof value === 'string' && value.trim().length > 0;

const CORE_REQUIREMENTS = ['MONGODB_URI', 'JWT_SECRET_KEY'] as const;

export const getMissingCoreEnvironment = (
  env: RuntimeEnvironment = process.env
): string[] =>
  CORE_REQUIREMENTS.filter((key) => !hasValue(env[key]));

/** Settings too weak for production. Names only, never values. */
export const getWeakEnvironment = (env: RuntimeEnvironment = process.env): string[] => {
  const weak: string[] = [];
  if ((env.JWT_SECRET_KEY ?? '').trim().length < 32) weak.push('JWT_SECRET_KEY must be at least 32 characters');
  const uri = env.MONGODB_URI ?? '';
  const local = /^mongodb:\/\/([^@/]*@)?(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(uri);
  const encrypted = /^mongodb\+srv:/i.test(uri) || /[?&](tls|ssl)=true(&|$)/i.test(uri);
  const loosened = /[?&]((tls|ssl)=false|tls(Insecure|AllowInvalidCertificates|AllowInvalidHostnames)=true)(&|$)/i.test(uri);
  if (!local && (!encrypted || loosened)) weak.push('MONGODB_URI must use an encrypted (TLS) connection');
  return weak;
};

export const getProviderCapabilities = (
  env: RuntimeEnvironment = process.env
) => ({
  google: hasValue(env.PLACES_API_KEY),
  golf: hasValue(env.GOLF_API_KEY),
});
