import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';

export interface GoogleAccount {
  googleId: string;
  email: string;
}

/** Checks the credential Google gave the browser. Tests swap in a fake. */
export class GoogleVerifier {
  private readonly client = new OAuth2Client();

  readonly clientId: string | null = process.env.GOOGLE_CLIENT_ID || null;

  async verify(credential: string): Promise<GoogleAccount> {
    if (!this.clientId) {
      throw new ServiceUnavailableException('Sign-in is not set up on this server.');
    }
    const ticket = await this.client
      .verifyIdToken({ idToken: credential, audience: this.clientId })
      .catch(() => null);
    const claims = ticket?.getPayload();
    if (!claims?.email || !claims.email_verified) {
      throw new UnauthorizedException('Google sign-in failed.');
    }
    return { googleId: claims.sub, email: claims.email };
  }
}
