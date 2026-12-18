export type NodeProtocol =
  | 'anytls'
  | 'http'
  | 'hysteria'
  | 'hysteria2'
  | 'shadowsocks'
  | 'shadowsocksr'
  | 'socks5'
  | 'trojan'
  | 'tuic'
  | 'vless'
  | 'vmess'
  | 'wireguard';

export type TransportType =
  | 'tcp'
  | 'ws'
  | 'grpc'
  | 'http'
  | 'h2'
  | 'quic'
  | 'xhttp';

export interface TlsOptions {
  readonly enabled: boolean;
  readonly serverName?: string;
  readonly insecure?: boolean;
  readonly alpn?: readonly string[];
  readonly fingerprint?: string;
  readonly clientFingerprint?: string;
}

export interface RealityOptions {
  readonly publicKey: string;
  readonly shortId?: string;
  readonly supportX25519Mlkem768?: boolean;
}

export interface TransportOptions {
  readonly type: TransportType;
  readonly path?: string;
  readonly paths?: readonly string[];
  readonly host?: string;
  readonly hosts?: readonly string[];
  readonly method?: string;
  readonly httpHeaders?: Readonly<Record<string, readonly string[]>>;
  readonly serviceName?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

export interface NodeBase {
  readonly id: string;
  readonly sourceId: string;
  readonly sourceNodeKey: string;
  readonly displayName: string;
  readonly server: string;
  readonly port: number;
  readonly fingerprint: string;
  readonly tags: readonly string[];
  readonly udp?: boolean;
  readonly ipVersion?: 'dual' | 'ipv4' | 'ipv6' | 'ipv4-prefer' | 'ipv6-prefer';
  readonly extensions: Readonly<Record<string, unknown>>;
}

export interface VlessNode extends NodeBase {
  readonly protocol: 'vless';
  readonly spx?: string;
  readonly uuid: string;
  readonly flow?: string;
  readonly transport: TransportOptions;
  readonly tls?: TlsOptions;
  readonly reality?: RealityOptions;
}

export interface VmessNode extends NodeBase {
  readonly protocol: 'vmess';
  readonly uuid: string;
  readonly alterId?: number;
  readonly cipher?: string;
  readonly transport: TransportOptions;
  readonly tls?: TlsOptions;
}

export interface ShadowsocksNode extends NodeBase {
  readonly protocol: 'shadowsocks';
  readonly cipher: string;
  readonly password: string;
  readonly plugin?: string;
  readonly pluginOptions?: Readonly<Record<string, string | number | boolean>>;
}

export interface ShadowsocksRNode extends NodeBase {
  readonly protocol: 'shadowsocksr';
  readonly cipher: string;
  readonly password: string;
  readonly obfs: string;
  readonly protocolName: string;
  readonly obfsParam?: string;
  readonly protocolParam?: string;
}

export interface TrojanNode extends NodeBase {
  readonly protocol: 'trojan';
  readonly password: string;
  readonly transport: TransportOptions;
  readonly tls: TlsOptions;
}

export interface HysteriaNode extends NodeBase {
  readonly protocol: 'hysteria';
  readonly auth?: string;
  readonly upMbps?: number | string;
  readonly downMbps?: number | string;
  readonly obfs?: string;
  readonly tls?: TlsOptions;
}

export interface Hysteria2Node extends NodeBase {
  readonly protocol: 'hysteria2';
  readonly password: string;
  readonly obfs?: string;
  readonly obfsPassword?: string;
  readonly upMbps?: number | string;
  readonly downMbps?: number | string;
  readonly tls?: TlsOptions;
}

export interface TuicNode extends NodeBase {
  readonly protocol: 'tuic';
  readonly uuid: string;
  readonly password: string;
  readonly congestionController?: string;
  readonly udpRelayMode?: string;
  readonly tls?: TlsOptions;
}

export interface WireGuardNode extends NodeBase {
  readonly protocol: 'wireguard';
  readonly privateKey: string;
  readonly publicKey: string;
  readonly ip: readonly string[];
  readonly preSharedKey?: string;
  readonly mtu?: number;
}

export interface HttpNode extends NodeBase {
  readonly protocol: 'http';
  readonly username?: string;
  readonly password?: string;
  readonly tls?: TlsOptions;
}

export interface AnyTlsNode extends NodeBase {
  readonly protocol: 'anytls';
  readonly password: string;
  readonly tls: TlsOptions;
  readonly idleSessionCheckInterval?: number;
  readonly idleSessionTimeout?: number;
  readonly minIdleSession?: number;
}

export interface Socks5Node extends NodeBase {
  readonly protocol: 'socks5';
  readonly username?: string;
  readonly password?: string;
  readonly tls?: TlsOptions;
}

export type CanonicalNode =
  | AnyTlsNode
  | HttpNode
  | HysteriaNode
  | Hysteria2Node
  | ShadowsocksNode
  | ShadowsocksRNode
  | Socks5Node
  | TrojanNode
  | TuicNode
  | VlessNode
  | VmessNode
  | WireGuardNode;
