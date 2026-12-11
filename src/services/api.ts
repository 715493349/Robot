import type {
  ActionSequenceRecord,
  ActionSequenceStep,
  AuditLogRecord,
  AuthStatusResponse,
  DiagnosticReport,
  MissionRecord,
  OperatorUser,
  RobotModelId,
  RobotPosture,
  RobotUnit,
} from '../types/unitree';

class ApiClient {
  private token: string | null = null;

  setToken(token: string | null) {
    this.token = token;
  }

  getToken() {
    return this.token;
  }

  private async request<T>(url: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const res = await fetch(url, {
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(typeof data.error === 'string' ? data.error : `请求失败 (${res.status})`);
    }
    return data as T;
  }

  getAuthStatus(): Promise<AuthStatusResponse> {
    return this.request<AuthStatusResponse>('/api/auth/status');
  }

  register(payload: { username: string; displayName: string; password: string }): Promise<{ token: string; user: OperatorUser }> {
    return this.request<{ token: string; user: OperatorUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  login(payload: { username: string; password: string }): Promise<{ token: string; user: OperatorUser }> {
    return this.request<{ token: string; user: OperatorUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  logout(): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  }

  getRobots(): Promise<{ robots: RobotUnit[] }> {
    return this.request<{ robots: RobotUnit[] }>('/api/robots');
  }

  getRobot(id: RobotModelId): Promise<{ robot: RobotUnit }> {
    return this.request<{ robot: RobotUnit }>(`/api/robots/${id}`);
  }

  sendCommand(
    id: RobotModelId,
    command: {
      posture?: RobotPosture;
      gaitMode?: string;
      speedMps?: number;
      lidarActive?: boolean;
      obstacleAvoidance?: boolean;
      headlightBrightness?: number;
      explodedFactor?: number;
    },
  ): Promise<{ robot: RobotUnit }> {
    return this.request<{ robot: RobotUnit }>(`/api/robots/${id}/command`, {
      method: 'POST',
      body: JSON.stringify(command),
    });
  }

  updateJoint(
    robotId: RobotModelId,
    partKey: string,
    payload: { currentAngleDeg?: number; calibrateZero?: boolean },
  ): Promise<{ robot: RobotUnit }> {
    return this.request<{ robot: RobotUnit }>(`/api/robots/${robotId}/joints/${partKey}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  getMissions(robotId?: RobotModelId): Promise<{ missions: MissionRecord[] }> {
    const query = robotId ? `?robotId=${encodeURIComponent(robotId)}` : '';
    return this.request<{ missions: MissionRecord[] }>(`/api/missions${query}`);
  }

  createMission(payload: {
    robotId: RobotModelId;
    title: string;
    missionType: MissionRecord['missionType'];
    waypointsCount: number;
    distanceM: number;
  }): Promise<{ mission: MissionRecord }> {
    return this.request<{ mission: MissionRecord }>('/api/missions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateMission(
    missionId: string,
    payload: { status?: MissionRecord['status']; progressPct?: number },
  ): Promise<{ mission: MissionRecord }> {
    return this.request<{ mission: MissionRecord }>(`/api/missions/${missionId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  deleteMission(missionId: string): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(`/api/missions/${missionId}`, { method: 'DELETE' });
  }

  getDiagnostics(robotId: RobotModelId): Promise<{ diagnostics: DiagnosticReport[] }> {
    return this.request<{ diagnostics: DiagnosticReport[] }>(`/api/robots/${robotId}/diagnostics`);
  }

  runDiagnostic(robotId: RobotModelId): Promise<{ report: DiagnosticReport }> {
    return this.request<{ report: DiagnosticReport }>(`/api/robots/${robotId}/diagnostics`, { method: 'POST' });
  }

  checkOta(robotId: RobotModelId): Promise<{
    upToDate: boolean;
    currentFirmware: string;
    sdkVersion: string;
    checkedAt: string;
    releaseNotes: string;
  }> {
    return this.request(`/api/robots/${robotId}/ota-check`, { method: 'POST' });
  }

  getAuditLogs(robotId: RobotModelId): Promise<{ logs: AuditLogRecord[] }> {
    return this.request<{ logs: AuditLogRecord[] }>(`/api/robots/${robotId}/logs`);
  }

  getSequences(robotId?: RobotModelId): Promise<{ sequences: ActionSequenceRecord[] }> {
    const query = robotId ? `?robotId=${encodeURIComponent(robotId)}` : '';
    return this.request<{ sequences: ActionSequenceRecord[] }>(`/api/sequences${query}`);
  }

  createSequence(payload: {
    robotId: RobotModelId;
    name: string;
    description?: string;
    steps: ActionSequenceStep[];
  }): Promise<{ sequence: ActionSequenceRecord }> {
    return this.request<{ sequence: ActionSequenceRecord }>('/api/sequences', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  executeSequence(seqId: string): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(`/api/sequences/${seqId}/execute`, { method: 'POST' });
  }

  deleteSequence(seqId: string): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>(`/api/sequences/${seqId}`, { method: 'DELETE' });
  }
}

export const api = new ApiClient();
