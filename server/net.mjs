// Direcciones por las que los celulares pueden alcanzar esta laptop. Lo usan el servidor local y el de desarrollo (Vite)
// para el endpoint /__net: la consola arma el QR con la IP real en vez de «localhost».
import os from 'node:os';

export function lanIps() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/^(lo|docker|veth|br-|virbr|vmnet|vboxnet|podman|cni)/i.test(name)) continue;
    for (const i of list ?? []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const [a, b] = i.address.split('.').map(Number);
      const priv = a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
      const vpn = a === 100 && b >= 64 && b <= 127;                 // Tailscale / CGNAT
      if (a === 169) continue;                                       // sin DHCP
      out.push({ ip: i.address, name, kind: priv ? 'lan' : vpn ? 'vpn' : 'other',
        label: priv ? (/^(w|wl)/i.test(name) ? 'Wi-Fi' : 'Red local') : vpn ? 'Tailscale (solo tus dispositivos)' : 'Otra red' });
    }
  }
  const rank = { lan: 0, other: 1, vpn: 2 };
  return out.sort((x, y) => rank[x.kind] - rank[y.kind]);
}
/** Devuelve true si atendió la petición. */
export function netHandler(req, res) {
  if (req.url?.split('?')[0] !== '/__net') return false;
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify({ ips: lanIps() }));
  return true;
}
