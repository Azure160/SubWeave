export interface SubscriptionUsage {
  readonly uploadedBytes?: bigint;
  readonly downloadedBytes?: bigint;
  readonly totalBytes?: bigint;
  readonly expiresAt?: string;
  readonly resetDay?: number;
}

function unsignedInteger(value: string | undefined): bigint | undefined {
  return value && /^\d+$/.test(value) ? BigInt(value) : undefined;
}

export function parseSubscriptionUserInfo(
  value: string | undefined,
): SubscriptionUsage | undefined {
  if (!value) return undefined;
  const fields = new Map(
    value.split(';').flatMap((part) => {
      const separator = part.indexOf('=');
      if (separator < 0) return [];
      return [
        [
          part.slice(0, separator).trim().toLowerCase(),
          part.slice(separator + 1).trim(),
        ] as const,
      ];
    }),
  );
  const uploadedBytes = unsignedInteger(fields.get('upload'));
  const downloadedBytes = unsignedInteger(fields.get('download'));
  const totalBytes = unsignedInteger(fields.get('total'));
  const expire = unsignedInteger(fields.get('expire'));
  const resetDayValue = fields.get('reset-day');
  const resetDay =
    resetDayValue && /^\d{1,2}$/.test(resetDayValue)
      ? Number(resetDayValue)
      : undefined;
  // HTTP metadata is untrusted; out-of-range dates must not abort a refresh.
  const expiresAt =
    expire && expire > 0n && expire <= 8_640_000_000_000n
      ? new Date(Number(expire) * 1000).toISOString()
      : undefined;
  const result: SubscriptionUsage = {
    ...(uploadedBytes !== undefined ? { uploadedBytes } : {}),
    ...(downloadedBytes !== undefined ? { downloadedBytes } : {}),
    ...(totalBytes !== undefined ? { totalBytes } : {}),
    ...(expiresAt ? { expiresAt } : {}),
    ...(resetDay !== undefined && resetDay >= 1 && resetDay <= 31
      ? { resetDay }
      : {}),
  };
  return Object.keys(result).length ? result : undefined;
}
