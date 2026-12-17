import { isIpInCidr } from './intranet.guard';

describe('IntranetGuard CIDR matching', () => {
  it('accepts RFC1918 private intranet IPs and localhost', () => {
    expect(isIpInCidr('10.24.10.5', '10.0.0.0/8')).toBe(true);
    expect(isIpInCidr('192.168.1.42', '192.168.0.0/16')).toBe(true);
    expect(isIpInCidr('::ffff:172.16.4.9', '172.16.0.0/12')).toBe(true);
    expect(isIpInCidr('::1', '127.0.0.1/32')).toBe(true);
  });

  it('rejects public internet IPs outside allowed intranet CIDRs', () => {
    expect(isIpInCidr('8.8.8.8', '10.0.0.0/8')).toBe(false);
    expect(isIpInCidr('203.0.113.10', '192.168.0.0/16')).toBe(false);
  });
});
