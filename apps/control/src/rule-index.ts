/** Ordered first-match index shared by the text editor and the offline route audit. */
interface Hit {
  index: number;
  target: string;
}
interface Trie {
  children: Map<string, Trie>;
  hit?: Hit;
}
function trie(): Trie {
  return { children: new Map() };
}
function earlier(a: Hit | undefined, b: Hit | undefined) {
  return a && (!b || a.index < b.index) ? a : b;
}
function network(m: string, value: string) {
  const [addr = '', bits = ''] = value.split('/');
  const width = m === 'IP-CIDR' ? 32 : 128;
  if (!/^\d{1,3}$/u.test(bits) || Number(bits) > width) return;
  let key = '';
  if (width === 32) {
    if (!/^\d{1,3}(?:\.\d{1,3}){3}$/u.test(addr)) return;
    key = addr
      .split('.')
      .map((x) => Number(x).toString(2).padStart(8, '0'))
      .join('');
  } else {
    try {
      const [left = '', right = ''] = new URL('http://[' + addr + ']/').hostname
        .slice(1, -1)
        .split('::');
      const a = left ? left.split(':') : [],
        b = right ? right.split(':') : [];
      key = [...a, ...Array<string>(8 - a.length - b.length).fill('0'), ...b]
        .map((x) => parseInt(x, 16).toString(2).padStart(16, '0'))
        .join('');
    } catch {
      return;
    }
  }
  return key.slice(0, Number(bits));
}

export class RuleIndex {
  private exact = new Map<string, Hit>();
  private suffixes = new Map<string, Hit>();
  private words = trie();
  private networks = new Map<string, Map<string, Hit>>();
  private transports = new Map<string, Hit>();
  private keyword(text: string) {
    let hit: Hit | undefined;
    if (!this.words.children.size) return hit;
    for (let i = 0; i < text.length; i++) {
      let node: Trie | undefined = this.words;
      for (let j = i; j < text.length && node; j++) {
        node = node.children.get(text.charAt(j));
        hit = earlier(hit, node?.hit);
        if (node?.hit) break;
      }
    }
    return hit;
  }
  add(
    index: number,
    m: string,
    value: string,
    target: string,
    noResolve = false,
  ) {
    let v =
      m.startsWith('DOMAIN') || ['NETWORK', 'GEOIP', 'GEOSITE'].includes(m)
        ? value.toLowerCase()
        : value;
    const domain = m === 'DOMAIN' || m === 'DOMAIN-SUFFIX';
    if (domain && /\P{ASCII}/u.test(v)) {
      try {
        v = new URL('https://' + v).hostname;
      } catch {
        /* Invalid input is handled by line validation. */
      }
    }
    const family = m + ':' + (noResolve ? '1' : '0');
    const subnet =
      m === 'IP-CIDR' || m === 'IP-CIDR6' ? network(m, v) : undefined;
    const key = family + ':' + (subnet ?? v);
    const first = this.exact.get(key);
    const hit = { index, target };
    let covered = first;
    if (this.transports.size === 2)
      covered = earlier(covered, this.transports.get('tcp'));
    if (domain) {
      for (let parent = v; parent; ) {
        covered = earlier(covered, this.suffixes.get(parent));
        const dot = parent.indexOf('.');
        if (dot < 0) break;
        parent = parent.slice(dot + 1);
      }
    }
    if (domain || m === 'DOMAIN-KEYWORD')
      covered = earlier(covered, this.keyword(v));
    let nets = this.networks.get(family);
    if (subnet !== undefined) {
      if (!nets) {
        nets = new Map();
        this.networks.set(family, nets);
      }
      for (let n = 0; n <= subnet.length; n++)
        covered = earlier(covered, nets.get(subnet.slice(0, n)));
    }
    // PASS can continue matching. It must never shadow a later terminal rule.
    if (!covered && target !== 'PASS') {
      this.exact.set(key, hit);
      if (m === 'NETWORK' && ['tcp', 'udp'].includes(v))
        this.transports.set(v, hit);
      if (m === 'DOMAIN-SUFFIX') this.suffixes.set(v, hit);
      if (m === 'DOMAIN-KEYWORD') {
        let node = this.words;
        for (let i = 0; i < v.length; i++) {
          const c = v.charAt(i);
          let child = node.children.get(c);
          if (!child) {
            child = trie();
            node.children.set(c, child);
          }
          node = child;
        }
        node.hit = hit;
      }
      if (subnet !== undefined) nets?.set(subnet, hit);
    }
    if (!covered) return;
    return {
      index: covered.index,
      duplicate: first === covered && first.target === target,
      both: this.transports.size === 2 && !first,
    };
  }
}
