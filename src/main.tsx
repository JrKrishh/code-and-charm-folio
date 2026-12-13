import type { SupabaseClient } from "@supabase/supabase-js";

// "/" belongs to the desk (public/desk, started by index.html) on browsers that can draw it. There this file only
// lends the desk's contact form the site's database connection; everywhere else it starts the React app.
if (window.__deskOn) {
  window.__deskSend = async (message) => {
    const { supabase } = await import("@/integrations/supabase/client");
    // Same insert as ContactSection, and the same widening: the generated types predate contact_messages.
    const { error } = await (supabase as unknown as SupabaseClient).from("contact_messages").insert(message);
    if (error) throw error;
  };
} else {
  import("./boot.tsx");
}
