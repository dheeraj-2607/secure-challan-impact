
BEGIN;

-- ---------------------------------------------------------
-- A. Extend existing challans table
-- ---------------------------------------------------------

ALTER TABLE public.challans
  ADD COLUMN IF NOT EXISTS provider_id UUID
    REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS provider_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS provider_responded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS provider_response_message TEXT;

-- Add DECLINED to the existing status constraint.
ALTER TABLE public.challans
  DROP CONSTRAINT IF EXISTS challans_status_check;

ALTER TABLE public.challans
  DROP CONSTRAINT IF EXISTS challans_status_check_v2;

ALTER TABLE public.challans
  ADD CONSTRAINT challans_status_check_v2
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
      'CLOSED',
      'DECLINED'
    )
  );

CREATE INDEX IF NOT EXISTS idx_challans_provider_id
ON public.challans(provider_id);

-- ---------------------------------------------------------
-- B. Rate-limit failed Access ID verification attempts
-- ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.challan_access_attempts (
  user_id UUID PRIMARY KEY
    REFERENCES auth.users(id) ON DELETE CASCADE,

  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ
);

ALTER TABLE public.challan_access_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.challan_access_attempts
FROM anon, authenticated;

-- ---------------------------------------------------------
-- C. Short-lived verification grants
-- ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.challan_access_grants (
  provider_id UUID NOT NULL
    REFERENCES auth.users(id) ON DELETE CASCADE,

  challan_id TEXT NOT NULL
    REFERENCES public.challans(id) ON DELETE CASCADE,

  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,

  PRIMARY KEY (provider_id, challan_id)
);

ALTER TABLE public.challan_access_grants ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.challan_access_grants
FROM anon, authenticated;

-- ---------------------------------------------------------
-- D. Restrict challan reads to creator and accepted provider
-- ---------------------------------------------------------

DROP POLICY IF EXISTS "Creators can read their challans"
ON public.challans;

DROP POLICY IF EXISTS "Participants can read their challans"
ON public.challans;

CREATE POLICY "Participants can read their challans"
ON public.challans
FOR SELECT
TO authenticated
USING (
  creator_id = (SELECT auth.uid())
  OR provider_id = (SELECT auth.uid())
);

-- Keep the Access ID hash inaccessible through normal SELECT.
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

-- ---------------------------------------------------------
-- E. Access ID verification and limited preview
-- ---------------------------------------------------------

CREATE OR REPLACE FUNCTION public.lookup_challan_by_access_id(
  p_access_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$

DECLARE
  v_user_id UUID;
  v_email TEXT;
  v_attempts INTEGER;
  v_locked_until TIMESTAMPTZ;
  v_hash TEXT;
  v_challan public.challans%ROWTYPE;

BEGIN

  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT LOWER(email)
  INTO v_email
  FROM public.profiles
  WHERE id = v_user_id;

  IF v_email IS NULL THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;

  -- Check existing lockout.
  SELECT locked_until
  INTO v_locked_until
  FROM public.challan_access_attempts
  WHERE user_id = v_user_id;

  IF v_locked_until IS NOT NULL
     AND v_locked_until > NOW() THEN

    RETURN JSONB_BUILD_OBJECT(
      'success', false,
      'error', 'Too many attempts. Please try again later.'
    );

  END IF;

  -- Invalid format is also counted as a failed attempt.
  IF p_access_id IS NULL
     OR UPPER(BTRIM(p_access_id)) !~
        '^[A-HJ-NP-Z2-9]{5}$' THEN

    v_hash := NULL;

  ELSE

    v_hash := ENCODE(
      extensions.digest(
        CONVERT_TO(UPPER(BTRIM(p_access_id)), 'UTF8'),
        'sha256'
      ),
      'hex'
    );

  END IF;

  -- Find only a valid invitation addressed to this account.
  IF v_hash IS NOT NULL THEN

    SELECT *
    INTO v_challan
    FROM public.challans
    WHERE access_id_hash = v_hash
      AND LOWER(provider_email) = v_email
      AND invitation_expires_at > NOW()
      AND status IN (
        'AWAITING_CONFIRMATION',
        'CHANGE_REQUESTED'
      );

  END IF;

  -- Invalid code, wrong recipient, expired invitation or
  -- unavailable status all produce the same public error.
  IF NOT FOUND OR v_hash IS NULL THEN

    INSERT INTO public.challan_access_attempts (
      user_id,
      window_started_at,
      attempts,
      locked_until
    )
    VALUES (
      v_user_id,
      NOW(),
      1,
      NULL
    )
    ON CONFLICT (user_id)
    DO UPDATE SET

      attempts = CASE
        WHEN public.challan_access_attempts.window_started_at
             < NOW() - INTERVAL '15 minutes'
        THEN 1
        ELSE public.challan_access_attempts.attempts + 1
      END,

      window_started_at = CASE
        WHEN public.challan_access_attempts.window_started_at
             < NOW() - INTERVAL '15 minutes'
        THEN NOW()
        ELSE public.challan_access_attempts.window_started_at
      END,

      locked_until = CASE
        WHEN (
          CASE
            WHEN public.challan_access_attempts.window_started_at
                 < NOW() - INTERVAL '15 minutes'
            THEN 1
            ELSE public.challan_access_attempts.attempts + 1
          END
        ) >= 5
        THEN NOW() + INTERVAL '15 minutes'
        ELSE NULL
      END

    RETURNING attempts, locked_until
    INTO v_attempts, v_locked_until;

    RETURN JSONB_BUILD_OBJECT(
      'success', false,
      'error',
      CASE
        WHEN v_locked_until IS NOT NULL
             AND v_locked_until > NOW()
        THEN 'Too many attempts. Please try again later.'
        ELSE 'Unable to verify invitation. Check the code or contact the customer.'
      END
    );

  END IF;

  -- Successful verification clears failed attempts.
  DELETE FROM public.challan_access_attempts
  WHERE user_id = v_user_id;

  -- Create a 15-minute, user-specific verification grant.
  INSERT INTO public.challan_access_grants (
    provider_id,
    challan_id,
    verified_at,
    expires_at
  )
  VALUES (
    v_user_id,
    v_challan.id,
    NOW(),
    NOW() + INTERVAL '15 minutes'
  )
  ON CONFLICT (provider_id, challan_id)
  DO UPDATE SET
    verified_at = NOW(),
    expires_at = NOW() + INTERVAL '15 minutes';

  -- Return only preview fields.
  RETURN JSONB_BUILD_OBJECT(
    'success', true,

    'preview', JSONB_BUILD_OBJECT(
      'id', v_challan.id,
      'title', v_challan.title,
      'description', v_challan.description,
      'amount', v_challan.amount,
      'currency', v_challan.currency,
      'creator_name', v_challan.creator_name,
      'deadline', v_challan.deadline,
      'created_at', v_challan.created_at,
      'status', v_challan.status,
      'invitation_expires_at', v_challan.invitation_expires_at
    )
  );

END;

$function$;

-- ---------------------------------------------------------
-- F. Provider response function
-- ---------------------------------------------------------

CREATE OR REPLACE FUNCTION public.respond_to_service_challan(
  p_sac_id TEXT,
  p_action TEXT,
  p_message TEXT DEFAULT NULL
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
  v_challan public.challans%ROWTYPE;
  v_new_status TEXT;
  v_event_action TEXT;
  v_message TEXT;

BEGIN

  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT LOWER(email), full_name
  INTO v_email, v_name
  FROM public.profiles
  WHERE id = v_user_id;

  IF v_email IS NULL THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;

  IF UPPER(p_action) NOT IN (
    'ACCEPT',
    'DECLINE',
    'REQUEST_CHANGES'
  ) THEN
    RETURN JSONB_BUILD_OBJECT(
      'success', false,
      'error', 'Invalid response action.'
    );
  END IF;

  v_message := NULLIF(BTRIM(COALESCE(p_message, '')), '');

  IF v_message IS NOT NULL AND LENGTH(v_message) > 500 THEN
    RETURN JSONB_BUILD_OBJECT(
      'success', false,
      'error', 'Response message cannot exceed 500 characters.'
    );
  END IF;

  IF UPPER(p_action) = 'REQUEST_CHANGES'
     AND v_message IS NULL THEN
    RETURN JSONB_BUILD_OBJECT(
      'success', false,
      'error', 'Please explain which changes are required.'
    );
  END IF;

  -- Verify a recent successful Access ID lookup.
  IF NOT EXISTS (
    SELECT 1
    FROM public.challan_access_grants
    WHERE provider_id = v_user_id
      AND challan_id = p_sac_id
      AND expires_at > NOW()
  ) THEN
    RETURN JSONB_BUILD_OBJECT(
      'success', false,
      'error', 'Invitation verification expired. Enter the Access ID again.'
    );
  END IF;

  -- Lock the challan row during the response.
  SELECT *
  INTO v_challan
  FROM public.challans
  WHERE id = p_sac_id
  FOR UPDATE;

  IF NOT FOUND
     OR LOWER(v_challan.provider_email) <> v_email
     OR v_challan.invitation_expires_at <= NOW()
     OR v_challan.status NOT IN (
       'AWAITING_CONFIRMATION',
       'CHANGE_REQUESTED'
     ) THEN

    DELETE FROM public.challan_access_grants
    WHERE provider_id = v_user_id
      AND challan_id = p_sac_id;

    RETURN JSONB_BUILD_OBJECT(
      'success', false,
      'error', 'This invitation is no longer available.'
    );

  END IF;

  CASE UPPER(p_action)

    WHEN 'ACCEPT' THEN
      v_new_status := 'ACTIVE';
      v_event_action := 'PROVIDER_ACCEPTED';

    WHEN 'DECLINE' THEN
      v_new_status := 'DECLINED';
      v_event_action := 'PROVIDER_DECLINED';

    WHEN 'REQUEST_CHANGES' THEN
      v_new_status := 'CHANGE_REQUESTED';
      v_event_action := 'PROVIDER_REQUESTED_CHANGES';

  END CASE;

  UPDATE public.challans
  SET
    status = v_new_status,

    provider_id = CASE
      WHEN UPPER(p_action) = 'ACCEPT'
      THEN v_user_id
      ELSE provider_id
    END,

    provider_name = v_name,
    provider_accepted_at = CASE
      WHEN UPPER(p_action) = 'ACCEPT'
      THEN NOW()
      ELSE provider_accepted_at
    END,

    provider_responded_at = NOW(),
    provider_response_message = v_message,

    updated_at = NOW(),

    events = COALESCE(events, '[]'::jsonb)
      || JSONB_BUILD_ARRAY(
        JSONB_BUILD_OBJECT(
          'timestamp', NOW(),
          'actor', v_name,
          'action', v_event_action,
          'note', v_message
        )
      )

  WHERE id = p_sac_id;

  -- A verification grant can be used only for this response.
  DELETE FROM public.challan_access_grants
  WHERE provider_id = v_user_id
    AND challan_id = p_sac_id;

  RETURN JSONB_BUILD_OBJECT(
    'success', true,
    'challan_id', p_sac_id,
    'status', v_new_status,
    'message',
      CASE UPPER(p_action)
        WHEN 'ACCEPT' THEN 'Challan accepted successfully.'
        WHEN 'DECLINE' THEN 'Invitation declined.'
        ELSE 'Change request submitted.'
      END
  );

END;

$function$;

-- ---------------------------------------------------------
-- G. Function permissions
-- ---------------------------------------------------------

REVOKE ALL ON FUNCTION public.lookup_challan_by_access_id(TEXT)
FROM PUBLIC;

REVOKE ALL ON FUNCTION public.respond_to_service_challan(TEXT, TEXT, TEXT)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.lookup_challan_by_access_id(TEXT)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.respond_to_service_challan(TEXT, TEXT, TEXT)
TO authenticated;

COMMIT;
GRANT SELECT (provider_response_message)
ON public.challans
TO authenticated;