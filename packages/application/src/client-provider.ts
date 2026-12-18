export interface ClientProvider {
  readonly url: string;
  readonly behavior: 'domain' | 'ipcidr' | 'classical';
  readonly format: 'yaml' | 'text' | 'mrs';
  readonly interval: number;
  readonly confirmPublicUrl: true;
  readonly targetGroupId?: string | undefined;
  readonly targetBuiltIn?:
    | 'DIRECT'
    | 'REJECT'
    | 'REJECT-DROP'
    | 'PASS'
    | undefined;
}

// This is a public address embedded in every delivered file. Never resolve
// or request it on the server. Restrict it to plain public HTTPS paths.
export function validClientProvider(
  p: Omit<ClientProvider, 'confirmPublicUrl'> & { confirmPublicUrl: unknown },
): boolean {
  if (
    p.confirmPublicUrl !== true ||
    !['domain', 'ipcidr', 'classical'].includes(p.behavior) ||
    !['yaml', 'text', 'mrs'].includes(p.format) ||
    (p.format === 'mrs' && p.behavior === 'classical') ||
    !Number.isInteger(p.interval) ||
    p.interval < 300 ||
    p.interval > 2592000 ||
    !!p.targetBuiltIn === !!p.targetGroupId ||
    typeof p.url !== 'string' ||
    p.url.length > 4096 ||
    !/^https:\/\/[a-z0-9.-]+\/[a-z0-9._~+/-]+$/iu.test(p.url) ||
    /\/(?:\.{1,2}|token|password|secret|api[-_]?key)(?:\/|$)|(?:gh[pousr]_|github_pat_)/iu.test(
      p.url,
    )
  )
    return false;
  try {
    const { hostname } = new URL(p.url);
    return (
      hostname.length <= 253 &&
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/u.test(
        hostname,
      ) &&
      !/(^|\.)(localhost|local|localdomain|internal|home|lan|corp|intranet|arpa|onion|invalid|test|nip\.io|sslip\.io|lvh\.me|localtest\.me)$/u.test(
        hostname,
      )
    );
  } catch {
    return false;
  }
}
