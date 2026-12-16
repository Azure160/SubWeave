import type { BundleEnvironment } from '@subweave/distribution-bundle';

export function bundleEnvironment(
  values: Readonly<Record<string, string | undefined>>,
): BundleEnvironment {
  const url = values.SUBWEAVE_BUNDLE_URL;
  const publicKey = values.SUBWEAVE_BUNDLE_PUBLIC_KEY;
  const pepper = values.SUBWEAVE_TOKEN_PEPPER;
  if (!url || !publicKey || !pepper)
    throw new Error('Required SubWeave distribution environment is missing.');
  return {
    SUBWEAVE_BUNDLE_URL: url,
    SUBWEAVE_BUNDLE_PUBLIC_KEY: publicKey,
    SUBWEAVE_TOKEN_PEPPER: pepper,
    ...(values.SUBWEAVE_BUNDLE_AUTHORIZATION
      ? {
          SUBWEAVE_BUNDLE_AUTHORIZATION: values.SUBWEAVE_BUNDLE_AUTHORIZATION,
        }
      : {}),
  };
}
