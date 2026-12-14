export interface LocalNetworkSnapshot {
  clientIp: string;
  localIp: string | null;
  gateway: string;
  host: string;
  protocol: string;
  dnsServers: string[];
  effectiveType: string;
  downlinkMbps: number | null;
  rttMs: number | null;
  online: boolean;
}

async function discoverWebRtcLocalIp(): Promise<string | null> {
  if (typeof window === 'undefined' || typeof RTCPeerConnection === 'undefined') {
    return null;
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ip: string | null) => {
      if (settled) return;
      settled = true;
      resolve(ip);
    };
    const timer = window.setTimeout(() => finish(null), 500);
    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel('lurax-net');
      pc.onicecandidate = (ev) => {
        const cand = ev.candidate?.candidate;
        if (!cand) {
          window.clearTimeout(timer);
          pc.close();
          finish(null);
          return;
        }
        const match = /(\d{1,3}(?:\.\d{1,3}){3})/.exec(cand);
        if (match && !match[1].startsWith('0.')) {
          window.clearTimeout(timer);
          pc.close();
          finish(match[1]);
        }
      };
      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => {
          window.clearTimeout(timer);
          pc.close();
          finish(null);
        });
    } catch {
      window.clearTimeout(timer);
      finish(null);
    }
  });
}

export async function getLocalNetworkSnapshot(): Promise<LocalNetworkSnapshot> {
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string; downlink?: number; rtt?: number };
  };

  let clientIp = '127.0.0.1';
  let gateway = 'lurax-gateway';
  let host = typeof window !== 'undefined' ? window.location.host : 'localhost:3000';
  let protocol = typeof window !== 'undefined' ? window.location.protocol.replace(':', '') : 'http';
  let dnsServers = ['8.8.8.8', '1.1.1.1'];

  const [serverRes, localIp] = await Promise.all([
    fetch('/api/network/info')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    discoverWebRtcLocalIp(),
  ]);

  if (serverRes && typeof serverRes === 'object') {
    if (typeof serverRes.clientIp === 'string') clientIp = serverRes.clientIp;
    if (typeof serverRes.gateway === 'string') gateway = serverRes.gateway;
    if (typeof serverRes.host === 'string') host = serverRes.host;
    if (typeof serverRes.protocol === 'string') protocol = serverRes.protocol;
    if (Array.isArray(serverRes.dnsServers) && serverRes.dnsServers.length > 0) {
      dnsServers = serverRes.dnsServers;
    }
  }

  return {
    clientIp,
    localIp,
    gateway,
    host,
    protocol,
    dnsServers,
    effectiveType: nav.connection?.effectiveType || '4g',
    downlinkMbps: typeof nav.connection?.downlink === 'number' ? nav.connection.downlink : null,
    rttMs: typeof nav.connection?.rtt === 'number' ? nav.connection.rtt : null,
    online: navigator.onLine,
  };
}
