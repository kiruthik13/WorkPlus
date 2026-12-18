import { apiRequest, getApiBaseUrl } from '@/services/api/apiClient';
import {
  MockNetworkAccessService,
  NetworkAccessService,
} from './NetworkAccessService';
import {
  NetworkAccessState,
  NetworkSimulationScenario,
  NetworkVerificationResult,
} from './types';

interface BackendVerifyResponse {
  status: 'AUTHORIZED_NETWORK' | 'SERVER_UNREACHABLE';
  serverIdentity?: string;
  databaseReachable: boolean;
  timestamp: string;
}

/**
 * Production intranet network verification service.
 * Verifies connectivity against the private NestJS API and validates expected server identity.
 * Fails closed whenever the internal API is unreachable or rejects the request.
 */
export class BackendNetworkAccessService implements NetworkAccessService {
  readonly isSimulatorEnabled = false;

  getScenario(): NetworkSimulationScenario {
    return 'authorized_company_wifi';
  }

  setScenario(_scenario: NetworkSimulationScenario): void {
    // Simulator disabled in backend-enforced mode
  }

  setPermissionDenied(_denied: boolean): void {}
  setSessionExpired(_expired: boolean): void {}

  isAuthorizedState(state: NetworkAccessState): boolean {
    return state === 'AUTHORIZED_NETWORK';
  }

  async verifyAccess(_hasActiveSession: boolean): Promise<NetworkVerificationResult> {
    const verifiedAt = new Date().toISOString();
    try {
      const res = await apiRequest<BackendVerifyResponse>('/network/verify', {
        skipAuth: true,
      });

      const expectedIdentity =
        process.env.EXPO_PUBLIC_EXPECTED_SERVER_IDENTITY ?? 'workpulse-intranet-v1';

      if (res.serverIdentity !== expectedIdentity) {
        return {
          state: 'SERVER_IDENTITY_INVALID',
          scenario: 'invalid_server_identity',
          verifiedAt,
          message: `Received unexpected server identity while contacting ${getApiBaseUrl()}.`,
          isAuthorized: false,
          isSimulated: false,
          serverChallengePassed: false,
        };
      }

      if (res.status !== 'AUTHORIZED_NETWORK' || res.databaseReachable !== true) {
        return {
          state: 'SERVER_UNREACHABLE',
          scenario: 'internal_server_failure',
          verifiedAt,
          message: 'Internal database health check failed.',
          isAuthorized: false,
          isSimulated: false,
          serverChallengePassed: false,
        };
      }

      return {
        state: 'AUTHORIZED_NETWORK',
        scenario: 'authorized_company_wifi',
        verifiedAt,
        message: `Connected to private WorkPulse API (${res.serverIdentity ?? 'verified'}).`,
        isAuthorized: true,
        isSimulated: false,
        serverChallengePassed: true,
      };
    } catch {
      return {
        state: 'SERVER_UNREACHABLE',
        scenario: 'internal_server_failure',
        verifiedAt,
        message: `Unable to reach private WorkPulse API at ${getApiBaseUrl()}.`,
        isAuthorized: false,
        isSimulated: false,
        serverChallengePassed: false,
      };
    }
  }
}

export function createNetworkAccessService(): NetworkAccessService {
  const useBackend = process.env.EXPO_PUBLIC_USE_BACKEND_API === 'true';
  const allowSim =
    typeof __DEV__ !== 'undefined' &&
    __DEV__ &&
    process.env.EXPO_PUBLIC_ALLOW_NETWORK_SIMULATOR !== 'false';

  if (useBackend) {
    return new BackendNetworkAccessService();
  }
  return new MockNetworkAccessService({ allowSimulator: allowSim });
}
