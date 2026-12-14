/* eslint-disable @typescript-eslint/no-explicit-any -- api.js returns dynamic backend JSON */
export type IncidentStage =
  | 'PREVENTION'
  | 'POTENTIAL_EXPOSURE'
  | 'COMPROMISE'
  | 'CONFIRMED_INCIDENT'
  | 'UNCLEAR';

export interface ChatActionItem {
  type: 'navigate' | 'call' | 'link' | string;
  target: string;
  label: string;
  featureId?: string;
  category?: 'veyron_tool' | 'official_helpline' | 'official_portal' | 'official_support' | string;
}

export interface ChatApiResponse {
  response: string;
  emotion?: 'calm' | 'panic' | 'crisis' | 'normal';
  suggestedAction?: string;
  englishSummary?: string;
  hindiSummary?: string;
  quickActions?: ChatActionItem[];
  recommendedActions?: ChatActionItem[];
  incidentStage?: IncidentStage;
  incidentType?: string | null;
  urgencyLevel?: string | null;
  isEmergency?: boolean;
  fallbackType?: string | null;
}

export function chatWithSaathi(
  message: string,
  history?: Array<{ role: string; content: string }>,
  language?: string,
): Promise<ChatApiResponse>;

export function checkEmail(email: string): Promise<any>;

export function scanLink(url: string): Promise<any>;

export function checkApp(appName: string, packageName?: string): Promise<any>;

export function detectDeepfake(fileOrUrl: File | string | null): Promise<any>;

export function getHelplines(incidentType: string, userState: string): Promise<any>;

export function getCyberCell(params?: {
  state?: string;
  lat?: number;
  lng?: number;
  isGps?: boolean;
}): Promise<any>;

export function generateComplaintDraft(params?: {
  incidentDesc?: string;
  incidentType?: string;
  userState?: string;
}): Promise<any>;

export function scanQR(fileOrPayload: File | Blob | string): Promise<any>;

export function scanQRPayload(payloadText: string): Promise<any>;
