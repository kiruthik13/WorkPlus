import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { isIPv4, isIPv6 } from 'node:net';

function ipToInt(ip: string): number | null {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return null;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

export function isIpInCidr(rawIp: string, cidr: string): boolean {
  const ip = rawIp.startsWith('::ffff:') ? rawIp.slice(7) : rawIp;
  const [range, maskStr] = cidr.split('/');
  if (!range) return false;

  if (ip === '::1' && (range === '::1' || range === '127.0.0.1')) {
    return true;
  }

  if (!isIPv4(ip) || !isIPv4(range)) {
    return isIPv6(ip) && ip === range;
  }

  const maskBits = maskStr ? Number(maskStr) : 32;
  if (Number.isNaN(maskBits) || maskBits < 0 || maskBits > 32) return false;
  const ipInt = ipToInt(ip);
  const rangeInt = ipToInt(range);
  if (ipInt === null || rangeInt === null) return false;
  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  return (ipInt & mask) === (rangeInt & mask);
}

@Injectable()
export class IntranetGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const enforce = this.configService.get<boolean>('intranetEnforceCidr');
    if (!enforce) return true;

    const req = context.switchToHttp().getRequest<Request>();
    // Never trust arbitrary client-supplied X-Forwarded-For unless behind a verified internal proxy
    const remoteIp = req.socket?.remoteAddress ?? req.ip ?? '';
    const allowedCidrs =
      this.configService.get<string[]>('intranetAllowedCidrs') ?? [];

    const allowed = allowedCidrs.some((cidr) => isIpInCidr(remoteIp, cidr));
    if (!allowed) {
      throw new ForbiddenException({
        code: 'UNAUTHORIZED_NETWORK',
        message: 'Access restricted to authorized company intranet.',
      });
    }
    return true;
  }
}
