
export type PlatformRole = "USER" | "REVIEWER" | "ADMIN";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  platform_role: PlatformRole;
  created_at: string;
  updated_at: string;
}
