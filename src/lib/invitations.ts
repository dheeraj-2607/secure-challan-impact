
import { supabase } from "./supabase";

export interface InvitationPreview {
  id: string;
  title: string;
  description: string;
  amount: number;
  currency: string;
  creator_name: string;
  deadline: string;
  created_at: string;
  status: string;
  invitation_expires_at: string;
}

export type ProviderAction =
  | "ACCEPT"
  | "DECLINE"
  | "REQUEST_CHANGES";

interface LookupResponse {
  success: boolean;
  error?: string;
  preview?: InvitationPreview;
}

interface ResponseResult {
  success: boolean;
  error?: string;
  message?: string;
  challan_id?: string;
  status?: string;
}

// --------------------------------------------------
// 1. Verify Access ID and retrieve limited preview
// --------------------------------------------------

export async function lookupInvitation(
  accessId: string
): Promise<InvitationPreview> {

  const normalized = accessId.trim().toUpperCase();

  if (!/^[A-HJ-NP-Z2-9]{5}$/.test(normalized)) {
    throw new Error("Enter a valid five-character Access ID.");
  }

  const { data, error } = await supabase.rpc(
    "lookup_challan_by_access_id",
    {
      p_access_id: normalized,
    }
  );

  if (error) {
    console.error("Invitation lookup failed:", error);
    throw new Error(error.message);
  }

  const result = data as LookupResponse;

  if (!result?.success || !result.preview) {
    throw new Error(
      result?.error || "Unable to verify this invitation."
    );
  }

  return result.preview;
}

// --------------------------------------------------
// 2. Submit provider response
// --------------------------------------------------

export async function respondToInvitation(
  challanId: string,
  action: ProviderAction,
  message = ""
): Promise<ResponseResult> {

  const { data, error } = await supabase.rpc(
    "respond_to_service_challan",
    {
      p_sac_id: challanId,
      p_action: action,
      p_message: message.trim() || null,
    }
  );

  if (error) {
    console.error("Provider response failed:", error);
    throw new Error(error.message);
  }

  const result = data as ResponseResult;

  if (!result?.success) {
    throw new Error(
      result?.error || "Unable to submit your response."
    );
  }

  return result;
}
export interface RevisionInput {
  challanId: string;
  title: string;
  description: string;
  amount: number | null;
  deadline: string;
}

export async function reviseChallan(
  input: RevisionInput
): Promise<{
  challanId: string;
  accessId: string;
}> {

  const { data, error } = await supabase.rpc(
    "revise_service_challan",
    {
      p_sac_id: input.challanId,
      p_title: input.title.trim(),
      p_description: input.description.trim(),
      p_amount: input.amount,
      p_deadline: input.deadline,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  const result = data as {
    success: boolean;
    error?: string;
    challan_id?: string;
    access_id?: string;
  };

  if (
    !result?.success ||
    !result.challan_id ||
    !result.access_id
  ) {
    throw new Error(
      result?.error || "Unable to revise the challan."
    );
  }

  return {
    challanId: result.challan_id,
    accessId: result.access_id,
  };
}