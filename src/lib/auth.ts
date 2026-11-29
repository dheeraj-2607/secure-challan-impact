
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import type { Profile } from "../types/database";
import type { User } from "./store";

function mapProfileToUser(profile: Profile): User {
  return {
    id: profile.id,
    name: profile.full_name,
    email: profile.email,
    identifier: profile.email,

    // Compatibility with the existing frontend.
    // These are UI permissions derived from the database.
    // The database remains the authority.
    permissions:
      profile.platform_role === "ADMIN"
        ? ["admin"]
        : profile.platform_role === "REVIEWER"
          ? ["reviewer"]
          : [],
  };
}

export async function getProfile(
  authUser: SupabaseUser
): Promise<User> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, platform_role, created_at, updated_at"
    )
    .eq("id", authUser.id)
    .single();

  if (error) {
    throw new Error(`Unable to load user profile: ${error.message}`);
  }

  return mapProfileToUser(data as Profile);
}

export async function getCurrentUser(): Promise<User | null> {
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    throw error;
  }

  if (!data.session?.user) {
    return null;
  }

  return getProfile(data.session.user);
}

export async function signUp(
  name: string,
  email: string,
  password: string
) {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (cleanName.split(/\s+/).length < 2) {
    throw new Error("Please enter your full name.");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("Please enter a valid email address.");
  }

  if (password.length < 8) {
    throw new Error("Password must contain at least 8 characters.");
  }

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: {
        full_name: cleanName,
      },
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  if (!data.session || !data.user) {
    return {
      user: null,
      confirmationRequired: true,
    };
  }

  const user = await getProfile(data.user);

  return {
    user,
    confirmationRequired: false,
  };
}

export async function signIn(
  email: string,
  password: string
): Promise<User> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    throw new Error("Incorrect email or password.");
  }

  if (!data.user) {
    throw new Error("Unable to authenticate user.");
  }

  return getProfile(data.user);
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw new Error(error.message);
  }
}

export async function sendPasswordReset(
  email: string
): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    {
      redirectTo: window.location.origin,
    }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function updatePassword(
  newPassword: string
): Promise<void> {
  if (newPassword.length < 8) {
    throw new Error("Password must contain at least 8 characters.");
  }

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    throw new Error(error.message);
  }
}
