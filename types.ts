
export enum AppStatus {
  STANDBY = 'STANDBY',
  ACTIVE = 'ACTIVE',
  ALERT = 'ALERT'
}

export interface SecurityLog {
  id: string;
  timestamp: string;
  event: string;
  type: 'INFO' | 'WARNING' | 'CRITICAL';
}

export interface MotionData {
  isMoving: boolean;
  intensity: number;
}
