const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const canShareEmergencyDraft = Boolean(supabaseUrl && supabaseAnonKey);

function getSessionId(): string {
  const id = crypto.randomUUID();
  try {
    const existing = sessionStorage.getItem('veyron_session_id');
    if (existing) return existing;
    sessionStorage.setItem('veyron_session_id', id);
  } catch {
    // Use a one-time ID when the browser disallows session storage.
  }
  return id;
}

export async function shareEmergencyDraft(incidentType: string, template: string) {
  if (!canShareEmergencyDraft) throw new Error('Sharing is unavailable.');

  // Only load the SDK and create a session ID once the user chooses to share.
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await client.from('emergency_reports').insert({
    session_id: getSessionId(),
    incident_type: incidentType,
    description: incidentType,
    complaint_draft: template,
  });
  if (error) throw error;
}
