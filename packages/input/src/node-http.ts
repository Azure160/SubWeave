import { lookup } from 'node:dns/promises';
import { request as httpRequest, type RequestOptions } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP, type LookupFunction, type TcpNetConnectOpts } from 'node:net';

import type {
  DnsResolver,
  SafeHttpRequest,
  SafeHttpResponse,
  SafeHttpTransport,
} from './fetch.js';

export const nodeDnsResolver: DnsResolver = {
  async resolve(hostname) {
    const results = await lookup(hostname, { all: true, verbatim: true });
    return results.map(({ address }) => address);
  },
};

function responseHeaders(
  headers: Readonly<Record<string, string | readonly string[] | undefined>>,
): Readonly<Record<string, string>> {
  return Object.fromEntries(
    Object.entries(headers).flatMap(([name, value]) => {
      if (value === undefined) return [];
      return [
        [
          name.toLowerCase(),
          typeof value === 'string' ? value : value.join(', '),
        ],
      ];
    }),
  );
}

export class NodeSafeHttpTransport implements SafeHttpTransport {
  execute(
    request: SafeHttpRequest,
    approvedAddresses: readonly string[],
  ): Promise<SafeHttpResponse> {
    const addresses = [...new Set(approvedAddresses)].map((address) => ({
      address,
      family: isIP(address),
    }));
    const selected = addresses[0]?.address;
    const family = selected ? isIP(selected) : 0;
    if (!selected || !family || addresses.some((item) => item.family === 0))
      return Promise.reject(new Error('No approved connection address.'));
    const pinnedLookup: LookupFunction = (_hostname, options, callback) => {
      if (typeof options === 'object' && options.all) {
        // Happy Eyeballs retries only this audited list; it must never resolve DNS again.
        callback(null, addresses);
        return;
      }
      callback(null, selected, family);
    };
    const send = request.url.protocol === 'https:' ? httpsRequest : httpRequest;
    return new Promise((resolve, reject) => {
      const connectionOptions: RequestOptions &
        Pick<
          TcpNetConnectOpts,
          'autoSelectFamily' | 'autoSelectFamilyAttemptTimeout'
        > = {
        method: 'GET',
        headers: request.headers,
        lookup: pinnedLookup,
        signal: request.signal,
        agent: false,
        autoSelectFamily: true,
        autoSelectFamilyAttemptTimeout: 250,
      };
      const outgoing = send(request.url, connectionOptions, (incoming) => {
        resolve({
          status: incoming.statusCode ?? 0,
          headers: responseHeaders(incoming.headers),
          body: incoming,
        });
      });
      outgoing.once('error', reject);
      outgoing.end();
    });
  }
}
