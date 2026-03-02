import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { Request } from 'express';

@Injectable()
export class HmacGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req: Request & { rawBody?: Buffer } = context
      .switchToHttp()
      .getRequest();

    const signature = req.headers['x-hmac-signature'] as string | undefined;
    if (!signature) {
      throw new UnauthorizedException('Missing x-hmac-signature header');
    }

    const rawBody = req.rawBody;
    if (!rawBody || rawBody.length === 0) {
      throw new UnauthorizedException('Empty or missing request body');
    }

    const secret = this.config.getOrThrow<string>('HMAC_SECRET');
    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    // Lengths must match before timingSafeEqual to avoid a thrown RangeError
    if (
      signature.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    ) {
      throw new UnauthorizedException('Invalid HMAC signature');
    }

    return true;
  }
}
