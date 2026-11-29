
-- =========================================================
-- SECURECHALLAN - PHASE 2
-- Challan persistence and secure server-side ID generation
-- =========================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. Challans table
CREATE TABLE IF NOT EXISTS public.challans (
    id TEXT PRIMARY KEY,

    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Service Dispute',
    description TEXT NOT NULL,

    amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT '₹',

    creator_id UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE CASCADE,

    creator_name TEXT NOT NULL,
    creator_email TEXT NOT NULL,

    creator_role TEXT NOT NULL DEFAULT 'customer'
        CHECK (creator_role = 'customer'),

    provider_name TEXT NOT NULL DEFAULT 'Service Provider',
    provider_email TEXT NOT NULL,

    responder_role TEXT NOT NULL DEFAULT 'provider'
        CHECK (responder_role = 'provider'),

    access_id_hash TEXT NOT NULL UNIQUE,

    invitation_expires_at TIMESTAMPTZ NOT NULL,

    status TEXT NOT NULL DEFAULT 'AWAITING_CONFIRMATION'
        CHECK (
            status IN (
                'DRAFT',
                'AWAITING_CONFIRMATION',
                'CHANGE_REQUESTED',
                'ACTIVE',
                'UNDER_RESOLUTION',
                'OVERDUE',
                'ESCALATED',
                'RESOLVED',
                'CLOSED'
            )
        ),

    deadline DATE NOT NULL,

    evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
    events JSONB NOT NULL DEFAULT '[]'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Indexes
CREATE INDEX IF NOT EXISTS idx_challans_creator_id
ON public.challans(creator_id);

CREATE INDEX IF NOT EXISTS idx_challans_provider_email
ON public.challans(LOWER(provider_email));

CREATE INDEX IF NOT EXISTS idx_challans_created_at
ON public.challans(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_challans_status
ON public.challans(status);

-- 3. Enable RLS
ALTER TABLE public.challans ENABLE ROW LEVEL SECURITY;

-- Normal authenticated users can only read challans they created.
-- Provider lookup and reviewer/admin access will be implemented
-- through authorized operations in later phases.

DROP POLICY IF EXISTS "Creators can read their challans"
ON public.challans;

CREATE POLICY "Creators can read their challans"
ON public.challans
FOR SELECT
TO authenticated
USING (creator_id = (SELECT auth.uid()));

-- Do not allow direct browser inserts or updates.
REVOKE ALL ON TABLE public.challans FROM anon, authenticated;

REVOKE SELECT ON TABLE public.challans FROM authenticated;

GRANT SELECT (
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
    updated_at
)
ON TABLE public.challans TO authenticated;
-- 4. Secure creation function
CREATE OR REPLACE FUNCTION public.create_service_challan(
    p_title TEXT,
    p_description TEXT,
    p_amount NUMERIC,
    p_provider_email TEXT,
    p_deadline DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$

DECLARE
    v_user_id UUID;
    v_email TEXT;
    v_name TEXT;

    v_id TEXT;
    v_token TEXT;

    v_access_id TEXT;
    v_access_hash TEXT;

    v_characters CONSTANT TEXT :=
        'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    v_index INTEGER;
    v_i INTEGER;

    v_now TIMESTAMPTZ := NOW();

    v_row public.challans%ROWTYPE;

BEGIN

    -- 1. Verify authenticated user
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    -- 2. Get user's profile
    SELECT
        LOWER(p.email),
        p.full_name
    INTO
        v_email,
        v_name
    FROM public.profiles AS p
    WHERE p.id = v_user_id;

    IF v_email IS NULL THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;

    -- 3. Validate title
    IF p_title IS NULL
       OR LENGTH(BTRIM(p_title)) = 0
       OR LENGTH(BTRIM(p_title)) > 120 THEN

        RAISE EXCEPTION
            'Service details must be between 1 and 120 characters';
    END IF;

    -- 4. Validate description
    IF p_description IS NULL
       OR LENGTH(BTRIM(p_description)) = 0 THEN

        RAISE EXCEPTION 'Description is required';
    END IF;

    IF ARRAY_LENGTH(
        REGEXP_SPLIT_TO_ARRAY(BTRIM(p_description), '\s+'),
        1
    ) > 50 THEN

        RAISE EXCEPTION
            'Description cannot exceed 50 words';
    END IF;

    -- 5. Validate provider email
    IF p_provider_email IS NULL
       OR BTRIM(p_provider_email) !~
          '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN

        RAISE EXCEPTION 'Valid provider email is required';
    END IF;

    IF LOWER(BTRIM(p_provider_email)) = v_email THEN
        RAISE EXCEPTION
            'Customer and provider email must be different';
    END IF;

    -- 6. Validate amount
    IF COALESCE(p_amount, 0) < 0 THEN
        RAISE EXCEPTION 'Amount cannot be negative';
    END IF;

    -- 7. Validate deadline
    IF p_deadline IS NULL
       OR p_deadline < (
           (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE + 1
       ) THEN

        RAISE EXCEPTION
            'Deadline must be at least one day in the future';
    END IF;

    -- 8. Generate existing SAC ID format
    LOOP

        v_token := UPPER(
            ENCODE(extensions.gen_random_bytes(12), 'hex')
        );

        v_id :=
            'SAC-' ||
            SUBSTRING(v_token FROM 1 FOR 8) || '-' ||
            SUBSTRING(v_token FROM 9 FOR 8) || '-' ||
            SUBSTRING(v_token FROM 17 FOR 8);

        EXIT WHEN NOT EXISTS (
            SELECT 1
            FROM public.challans
            WHERE id = v_id
        );

    END LOOP;

    -- 9. Generate unique five-character Access ID
    LOOP

        v_access_id := '';

        FOR v_i IN 1..5 LOOP

            v_index :=
                (GET_BYTE(extensions.gen_random_bytes(1), 0) % 32) + 1;

            v_access_id :=
                v_access_id ||
                SUBSTRING(v_characters FROM v_index FOR 1);

        END LOOP;

        -- Store hash, not the original Access ID.
        v_access_hash := ENCODE(
            extensions.digest(
                CONVERT_TO(v_access_id, 'UTF8'),
                'sha256'
            ),
            'hex'
        );

        EXIT WHEN NOT EXISTS (
            SELECT 1
            FROM public.challans
            WHERE access_id_hash = v_access_hash
        );

    END LOOP;

    -- 10. Insert challan
    INSERT INTO public.challans (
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

        access_id_hash,
        invitation_expires_at,

        status,
        deadline,

        evidence,
        events,

        created_at,
        updated_at
    )
    VALUES (
        v_id,
        BTRIM(p_title),
        'Service Dispute',
        BTRIM(p_description),
        COALESCE(p_amount, 0),
        '₹',

        v_user_id,
        v_name,
        v_email,
        'customer',

        'Service Provider',
        LOWER(BTRIM(p_provider_email)),
        'provider',

        v_access_hash,
        v_now + INTERVAL '7 days',

        'AWAITING_CONFIRMATION',
        p_deadline,

        '[]'::jsonb,

        JSONB_BUILD_ARRAY(
            JSONB_BUILD_OBJECT(
                'timestamp', v_now,
                'actor', v_name,
                'action', 'CREATED',
                'note',
                'Customer created the challan and invited the service provider to review it.'
            )
        ),

        v_now,
        v_now
    )
    RETURNING * INTO v_row;

    -- 11. Return public challan data and raw Access ID once.
    -- Never return access_id_hash to the browser.
    RETURN JSONB_BUILD_OBJECT(

        'access_id', v_access_id,

        'challan', JSONB_BUILD_OBJECT(
            'id', v_row.id,
            'title', v_row.title,
            'category', v_row.category,
            'description', v_row.description,
            'amount', v_row.amount,
            'currency', v_row.currency,

            'creator_id', v_row.creator_id,
            'creator_name', v_row.creator_name,
            'creator_email', v_row.creator_email,
            'creator_role', v_row.creator_role,

            'provider_name', v_row.provider_name,
            'provider_email', v_row.provider_email,
            'responder_role', v_row.responder_role,

            'status', v_row.status,
            'deadline', v_row.deadline,
            'invitation_expires_at', v_row.invitation_expires_at,

            'evidence', v_row.evidence,
            'events', v_row.events,

            'created_at', v_row.created_at,
            'updated_at', v_row.updated_at
        )
    );

END;

$function$;

-- 5. Restrict function execution
REVOKE ALL ON FUNCTION public.create_service_challan(
    TEXT, TEXT, NUMERIC, TEXT, DATE
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_service_challan(
    TEXT, TEXT, NUMERIC, TEXT, DATE
) TO authenticated;
