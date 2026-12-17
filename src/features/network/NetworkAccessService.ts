import {
  NetworkAccessState,
  NetworkSimulationOption,
  NetworkSimulationScenario,
  NetworkVerificationResult,
} from './types';

export interface NetworkAccessService {
  readonly isSimulatorEnabled: boolean;
  getScenario(): NetworkSimulationScenario;
  setScenario(scenario: NetworkSimulationScenario): void;
  setPermissionDenied(denied: boolean): void;
  setSessionExpired(expired: boolean): void;
  verifyAccess(hasActiveSession: boolean): Promise<NetworkVerificationResult>;
  isAuthorizedState(state: NetworkAccessState): boolean;
}

export const NETWORK_SIMULATION_OPTIONS: NetworkSimulationOption[] = [
  {
    scenario: 'authorized_company_wifi',
    label: 'Authorized Company Wi-Fi',
    description: 'Internal LAN + internal HTTPS challenge & server identity verified.',
    expectedState: 'AUTHORIZED_NETWORK',
  },
  {
    scenario: 'company_wifi_no_internet',
    label: 'Company Wi-Fi (No Public Internet)',
    description: 'Intranet-only mode: internal API reachable without public internet.',
    expectedState: 'AUTHORIZED_NETWORK',
  },
  {
    scenario: 'home_wifi',
    label: 'Home Wi-Fi',
    description: 'External residential network — blocked by intranet policy.',
    expectedState: 'UNAUTHORIZED_NETWORK',
  },
  {
    scenario: 'mobile_data',
    label: 'Mobile Data (4G/5G)',
    description: 'Public cellular carrier — blocked by intranet policy.',
    expectedState: 'UNAUTHORIZED_NETWORK',
  },
  {
    scenario: 'personal_hotspot',
    label: 'Personal Hotspot',
    description: 'Untrusted tethered network — blocked by intranet policy.',
    expectedState: 'UNAUTHORIZED_NETWORK',
  },
  {
    scenario: 'guest_wifi',
    label: 'Guest Wi-Fi',
    description: 'Isolated visitor VLAN without internal API access.',
    expectedState: 'UNAUTHORIZED_NETWORK',
  },
  {
    scenario: 'disconnected',
    label: 'Disconnected Network',
    description: 'No active Wi-Fi or LAN interface.',
    expectedState: 'NETWORK_DISCONNECTED',
  },
  {
    scenario: 'internal_server_failure',
    label: 'Internal Server Failure',
    description: 'Company Wi-Fi connected, but internal NestJS API is unreachable.',
    expectedState: 'SERVER_UNREACHABLE',
  },
  {
    scenario: 'invalid_server_identity',
    label: 'Invalid Server Identity',
    description: 'TLS certificate / internal server identity challenge failed.',
    expectedState: 'SERVER_IDENTITY_INVALID',
  },
];

export interface MockNetworkServiceOptions {
  /**
   * Controls whether the development-only simulator can alter network outcomes.
   * In production builds (__DEV__ === false), simulator overrides are disabled
   * so this prototype service cannot become a production authorization bypass.
   */
  allowSimulator?: boolean;
  initialScenario?: NetworkSimulationScenario;
}

/**
 * Prototype-only mock implementation of NetworkAccessService.
 * NOTE: SSID or local IP alone is NEVER treated as proof of authorization;
 * verification requires a simulated internal server challenge + identity check.
 */
export class MockNetworkAccessService implements NetworkAccessService {
  readonly isSimulatorEnabled: boolean;
  private scenario: NetworkSimulationScenario;
  private permissionDenied = false;
  private sessionExpired = false;

  constructor(options: MockNetworkServiceOptions = {}) {
    const devFlag = typeof __DEV__ !== 'undefined' ? __DEV__ : true;
    this.isSimulatorEnabled = options.allowSimulator ?? devFlag;
    this.scenario = options.initialScenario ?? 'authorized_company_wifi';
  }

  getScenario(): NetworkSimulationScenario {
    return this.scenario;
  }

  setScenario(scenario: NetworkSimulationScenario): void {
    if (!this.isSimulatorEnabled) {
      // Production safety guard: refuse simulator overrides when disabled
      return;
    }
    this.scenario = scenario;
    this.permissionDenied = false;
  }

  setPermissionDenied(denied: boolean): void {
    if (!this.isSimulatorEnabled) return;
    this.permissionDenied = denied;
  }

  setSessionExpired(expired: boolean): void {
    if (!this.isSimulatorEnabled) return;
    this.sessionExpired = expired;
  }

  isAuthorizedState(state: NetworkAccessState): boolean {
    return state === 'AUTHORIZED_NETWORK';
  }

  async verifyAccess(hasActiveSession: boolean): Promise<NetworkVerificationResult> {
    const nowIso = new Date().toISOString();

    // Production bypass protection: mock service cannot authorize production traffic
    if (!this.isSimulatorEnabled) {
      return {
        state: 'UNAUTHORIZED_NETWORK',
        scenario: this.scenario,
        verifiedAt: nowIso,
        message: 'Mock network verification is disabled in production builds.',
        isAuthorized: false,
        isSimulated: false,
        serverChallengePassed: false,
      };
    }

    if (this.permissionDenied) {
      return {
        state: 'NETWORK_PERMISSION_DENIED',
        scenario: this.scenario,
        verifiedAt: nowIso,
        message: 'Simulated: Network state permission is required to verify company intranet access.',
        isAuthorized: false,
        isSimulated: true,
        serverChallengePassed: false,
      };
    }

    let state: NetworkAccessState = 'UNAUTHORIZED_NETWORK';
    let message = '';
    let serverChallengePassed = false;

    switch (this.scenario) {
      case 'authorized_company_wifi':
        state = 'AUTHORIZED_NETWORK';
        message = 'Simulated: Connected to authorized company intranet and internal server identity verified.';
        serverChallengePassed = true;
        break;
      case 'company_wifi_no_internet':
        state = 'AUTHORIZED_NETWORK';
        message = 'Simulated: Company intranet verified (operating without public internet).';
        serverChallengePassed = true;
        break;
      case 'home_wifi':
      case 'mobile_data':
      case 'personal_hotspot':
      case 'guest_wifi':
        state = 'UNAUTHORIZED_NETWORK';
        message = 'Simulated: This device is outside the authorized company network.';
        break;
      case 'disconnected':
        state = 'NETWORK_DISCONNECTED';
        message = 'Simulated: No network connection detected.';
        break;
      case 'internal_server_failure':
        state = 'SERVER_UNREACHABLE';
        message = 'Simulated: Internal WorkPulse API is currently unreachable.';
        break;
      case 'invalid_server_identity':
        state = 'SERVER_IDENTITY_INVALID';
        message = 'Simulated: Internal server TLS identity verification failed.';
        break;
    }

    if (state === 'AUTHORIZED_NETWORK' && hasActiveSession && this.sessionExpired) {
      return {
        state: 'SESSION_EXPIRED',
        scenario: this.scenario,
        verifiedAt: nowIso,
        message: 'Simulated: Network verified, but your session has expired. Please sign in again.',
        isAuthorized: false,
        isSimulated: true,
        serverChallengePassed: true,
      };
    }

    return {
      state,
      scenario: this.scenario,
      verifiedAt: nowIso,
      message,
      isAuthorized: state === 'AUTHORIZED_NETWORK',
      isSimulated: true,
      serverChallengePassed,
    };
  }
}

export const mockNetworkAccessService = new MockNetworkAccessService();
