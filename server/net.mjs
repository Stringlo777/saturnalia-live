// Direcciones por las que los celulares pueden alcanzar esta laptop. Lo usan el servidor local y el de desarrollo (Vite)
// para el endpoint /__net: la consola arma el QR con la IP real en vez de «localhost».
import os from 'node:os';

const virtual = /vEthernet|Hyper-V|WSL|Docker|VMware|VirtualBox|Wi-Fi Direct|Local Area Connection\*/i;
const wifi = /^(wi-?fi|wlan|wlp|wireless|airport)/i;

export function lanIps(interfaces = os.networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(interfaces)) {
    if (/^(lo|docker|veth(?!ernet)|br-|virbr|vmnet|vboxnet|podman|cni)/i.test(name)) continue;
    for (const i of list ?? []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const [a, b] = i.address.split('.').map(Number);
      const priv = a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
      const vpn = a === 100 && b >= 64 && b <= 127;                 // Tailscale / CGNAT
      if (a === 169) continue;                                       // sin DHCP
      out.push({ ip: i.address, name, kind: priv ? 'lan' : vpn ? 'vpn' : 'other',
        label: priv ? (virtual.test(name) ? 'Red virtual' : wifi.test(name) ? 'Wi-Fi' : 'Red local') : vpn ? 'Tailscale (solo tus dispositivos)' : 'Otra red' });
    }
  }
  const rank = entry => virtual.test(entry.name) ? 4 : entry.kind === 'lan' ? (wifi.test(entry.name) ? 0 : 1) : entry.kind === 'other' ? 2 : 3;
  return out.sort((x, y) => rank(x) - rank(y));
}
/** Devuelve true si atendió la petición. */
export function netHandler(req, res) {
  if (req.url?.split('?')[0] !== '/__net') return false;
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify({ ips: lanIps() }));
  return true;
}
