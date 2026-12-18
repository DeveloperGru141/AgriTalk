export interface AuthenticatedFarmer {
  /** Derived from the verified server-side session, never request JSON. */
  id: string;
}

export interface RequestAuthenticator {
  authenticate(request: Request): Promise<AuthenticatedFarmer | null>;
}
