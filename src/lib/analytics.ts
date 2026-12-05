// Visit counting with GoatCounter (https://www.goatcounter.com). It sets no
// cookies and stores no personal data. Counting is skipped on local
// development servers so testing doesn't inflate the numbers.

import { GOATCOUNTER_CODE } from '../config';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', ''];

export function startAnalytics(): void {
  if (!GOATCOUNTER_CODE) return;
  const host = location.hostname;
  if (LOCAL_HOSTS.includes(host) || host.endsWith('.localhost')) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${GOATCOUNTER_CODE}.goatcounter.com/count`;
  document.head.appendChild(s);
}
