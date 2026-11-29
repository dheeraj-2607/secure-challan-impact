
import { supabase } from "./supabase";

import type {
  Challan,
  ChallanEvent,
  ChallanStatus,
} from "./store";

interface CreateChallanInput {
  title: string;
  description: string;
  amount: number | null;
  providerEmail: string;
  deadline: string;
}

interface ChallanRow {
  id: string;
  title: string;
  category: string;
  description: string;
  amount: number | string;
  currency: string;

  creator_id: string;
  creator_name: string;
  creator_email: string;
  creator_role: "customer";

  provider_name: string;
  provider_email: string;
  responder_role: "provider";

  status: ChallanStatus;
  deadline: string;
  invitation_expires_at: string;

  evidence: string[] | null;
  events: ChallanEvent[] | null;

  created_at: string;
  updated_at: string;

  provider_response_message: string | null;

}

interface CreateChallanResponse {
  access_id: string;
  challan: ChallanRow;
}

function mapChallan(
  row: ChallanRow,
  accessId = ""
): Challan {
  return {
    id: row.id,

    title: row.title,
    category: row.category,
    description: row.description,

    amount: Number(row.amount),
    currency: row.currency,

    creatorId: row.creator_id,
    creatorName: row.creator_name,
    creatorIdentifier: row.creator_email,
    creatorRole: row.creator_role,

    responderName: row.provider_name,
    responderIdentifier: row.provider_email,
    responderRole: row.responder_role,

    accessId,
    invitationExpiresAt: row.invitation_expires_at,

    status: row.status,
    deadline: row.deadline,

    evidence: row.evidence ?? [],
    events: row.events ?? [],
    providerResponseMessage:
      row.provider_response_message ?? undefined,

    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// =====================================================
// CREATE CHALLAN
// =====================================================

export async function createChallan(
  input: CreateChallanInput
): Promise<{
  challan: Challan;
  accessId: string;
}> {

  const { data, error } = await supabase.rpc(
    "create_service_challan",
    {
      p_title: input.title.trim(),
      p_description: input.description.trim(),
      p_amount: input.amount,
      p_provider_email: input.providerEmail.trim().toLowerCase(),
      p_deadline: input.deadline,
    }
  );

  if (error) {
    console.error("Challan creation failed:", error);
    throw new Error(error.message);
  }

  if (!data?.challan || !data?.access_id) {
    throw new Error(
      "The server returned an invalid challan response."
    );
  }

  const response = data as CreateChallanResponse;

  return {
    challan: mapChallan(
      response.challan,
      response.access_id
    ),
    accessId: response.access_id,
  };
}

// =====================================================
// GET LOGGED-IN USER'S CHALLANS
// RLS ensures that only authorized rows are returned.
// =====================================================

export async function listMyChallans(): Promise<Challan[]> {

  const { data, error } = await supabase
    .from("challans")
    .select(CHALLAN_COLUMNS)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Unable to load challans:", error);
    throw new Error(error.message);
  }

  return (data ?? []).map((row) =>
    mapChallan(row as ChallanRow)
  );
}

// =====================================================
// GET ONE CHALLAN BY SAC ID
// =====================================================

export async function getChallanById(
  challanId: string
): Promise<Challan | null> {

  const { data, error } = await supabase
    .from("challans")
    .select(CHALLAN_COLUMNS)
    .eq("id", challanId)
    .maybeSingle();

  if (error) {
    console.error("Unable to load challan:", error);
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  return mapChallan(data as ChallanRow);
}
const CHALLAN_COLUMNS = `
  id,
  title,
  category,
  description,
  amount,
  currency,
  creator_id,
  creator_name,
  creator_email,
  creator_role,
  provider_name,
  provider_email,
  responder_role,
  invitation_expires_at,
  status,
  deadline,
  evidence,
  events,
  created_at,
  updated_at,
  provider_response_message
`;
