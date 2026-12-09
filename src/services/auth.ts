import jwt from 'jsonwebtoken';
import fs from 'fs/promises';
import { AppStoreConnectConfig } from '../types/index.js';

// Apple caps token lifetime at 20 minutes; refresh 5 minutes early so a
// token never expires mid-request under clock skew. Signing a token and
// re-reading the .p8 file on every API call is wasteful; cache both the
// signing result and any in-flight signing attempt.
const TOKEN_CACHE_MS = 15 * 60_000;

export class AuthService {
  private cachedToken: { token: string; expiresAt: number } | undefined;
  private pendingToken: Promise<string> | undefined;

  constructor(private config: AppStoreConnectConfig) {}

  async generateToken(): Promise<string> {
    if (this.cachedToken && Date.now() < this.cachedToken.expiresAt) {
      return this.cachedToken.token;
    }
    this.pendingToken ??= this.signToken().finally(() => {
      this.pendingToken = undefined;
    });
    return this.pendingToken;
  }

  private async signToken(): Promise<string> {
    this.validateConfig();
    const privateKey = await fs.readFile(this.config.privateKeyPath, 'utf-8');
    
    const token = jwt.sign({}, privateKey, {
      algorithm: 'ES256',
      expiresIn: '20m', // App Store Connect tokens can be valid for up to 20 minutes
      audience: 'appstoreconnect-v1',
      keyid: this.config.keyId,
      issuer: this.config.issuerId,
    });

    this.cachedToken = { token, expiresAt: Date.now() + TOKEN_CACHE_MS };
    return token;
  }

  validateConfig(): void {
    if (!this.config.keyId || !this.config.issuerId || !this.config.privateKeyPath) {
      throw new Error(
        "Missing required environment variables. Please set: " +
        "APP_STORE_CONNECT_KEY_ID, APP_STORE_CONNECT_ISSUER_ID, APP_STORE_CONNECT_P8_PATH"
      );
    }
  }
}