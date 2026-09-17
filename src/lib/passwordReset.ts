import { supabase } from "@/integrations/supabase/client";

export const requestPasswordReset = async (email: string, origin: string): Promise<void> => {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/reset-password`,
  });

  if (error) throw error;
};

export const updatePassword = async (password: string): Promise<void> => {
  const { error } = await supabase.auth.updateUser({ password });

  if (error) throw error;
};
