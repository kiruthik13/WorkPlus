export type NetworkAccessState =
  | 'CHECKING_NETWORK'
  | 'AUTHORIZED_NETWORK'
  | 'UNAUTHORIZED_NETWORK'
  | 'NETWORK_DISCONNECTED'
  | 'SERVER_UNREACHABLE'
  | 'SERVER_IDENTITY_INVALID'
  | 'NETWORK_PERMISSION_DENIED'
  | 'SESSION_EXPIRED';

export type NetworkSimulationScenario =
  | 'authorized_company_wifi'
  | 'company_wifi_no_internet'
  | 'home_wifi'
  | 'mobile_data'
  | 'personal_hotspot'
  | 'guest_wifi'
  | 'disconnected'
  | 'internal_server_failure'
  | 'invalid_server_identity';

export interface NetworkVerificationResult {
  state: NetworkAccessState;
  scenario: NetworkSimulationScenario;
  verifiedAt: string;
  message: string;
  isAuthorized: boolean;
  isSimulated: boolean;
  serverChallengePassed: boolean;
}

export interface NetworkSimulationOption {
  scenario: NetworkSimulationScenario;
  label: string;
  description: string;
  expectedState: NetworkAccessState;
}
