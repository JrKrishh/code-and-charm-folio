ALTER TABLE public.contact_messages
  ADD COLUMN IF NOT EXISTS emailed_at timestamptz;

CREATE OR REPLACE FUNCTION public.notify_contact_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  perform net.http_post(
    url := 'https://ntfy.sh',
    body := jsonb_build_object(
      'topic', 'boopathi-leads-539c233c9abbb656e3aee06f9a3c0c3c9fc7',
      'title', 'Portfolio enquiry — ' || new.name,
      'message', new.message || E'\n\nReply to: ' || new.email,
      'priority', 4,
      'tags', jsonb_build_array('incoming_envelope')
    )
  );

  perform net.http_post(
    url := 'https://snwsaxstiribjnlbqete.supabase.co/functions/v1/contact-email',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('id', new.id)
  );

  RETURN new;
END;
$$;