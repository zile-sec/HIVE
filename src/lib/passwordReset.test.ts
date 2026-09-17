import { describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth },
}));

import { requestPasswordReset, updatePassword } from "./passwordReset";

describe("password reset helpers", () => {
  it("sends a reset email back to the app password reset screen", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });

    await requestPasswordReset("beekeeper@example.com", "https://hive.example.com");

    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith(
      "beekeeper@example.com",
      { redirectTo: "https://hive.example.com/reset-password" },
    );
  });

  it("updates the signed-in recovery session password", async () => {
    auth.updateUser.mockResolvedValue({ error: null });

    await updatePassword("new-secure-password");

    expect(auth.updateUser).toHaveBeenCalledWith({ password: "new-secure-password" });
  });
});
