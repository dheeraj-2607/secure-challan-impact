
-- =====================================================
-- SECURECHALLAN - PHASE 1
-- User profiles and platform permissions
-- =====================================================

-- 1. Create profiles table
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id)
        ON DELETE CASCADE,

    full_name TEXT NOT NULL
        CHECK (char_length(trim(full_name)) >= 2),

    email TEXT NOT NULL UNIQUE,

    platform_role TEXT NOT NULL DEFAULT 'USER'
        CHECK (platform_role IN ('USER', 'REVIEWER', 'ADMIN')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3. Remove broad table permissions
REVOKE ALL ON TABLE public.profiles FROM anon, authenticated;

-- 4. Allow authenticated users to read permitted rows
GRANT SELECT ON TABLE public.profiles TO authenticated;

-- 5. Users may update their own full_name only.
-- They cannot update platform_role or email.
GRANT UPDATE (full_name)
ON TABLE public.profiles
TO authenticated;

-- 6. Users can only read their own profile
CREATE POLICY "Users can read their own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING (auth.uid() = id);

-- 7. Users can only update their own profile
CREATE POLICY "Users can update their own profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- 8. Update timestamp trigger
CREATE OR REPLACE FUNCTION public.update_profile_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER profile_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.update_profile_timestamp();

-- 9. Automatically create profile after signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (
        id,
        full_name,
        email,
        platform_role
    )
    VALUES (
        NEW.id,
        COALESCE(
            NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
            'New User'
        ),
        LOWER(NEW.email),
        'USER'
    );

    RETURN NEW;
END;
$$;

-- 10. Attach trigger to Supabase Auth
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();
