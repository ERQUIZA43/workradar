"use client";

import { useEffect, useMemo, useState } from "react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "../../lib/supabase";

export default function SetPasswordPage() {
  const supabase = useMemo(() => createClient(), []);

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [verificationType, setVerificationType] =
    useState<EmailOtpType>("recovery");

  const [verified, setVerified] = useState(false);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [verifying, setVerifying] = useState(false);
  const [saving, setSaving] = useState(false);

  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const type = params.get("type");

    if (type === "invite" || type === "recovery") {
      setVerificationType(type);
    }
  }, []);

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();

    setErrorMessage("");
    setMessage("");

    if (!email.trim()) {
      setErrorMessage("Enter the email address that received the WorkRadar email.");
      return;
    }

    if (!code.trim()) {
      setErrorMessage("Enter the setup code from the email.");
      return;
    }

    setVerifying(true);

    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: verificationType,
    });

    setVerifying(false);

    if (error) {
      setErrorMessage(
        "That setup code is invalid or expired. Use the newest WorkRadar email and try again."
      );
      return;
    }

    setVerified(true);
    setMessage("Email verified. Now create your WorkRadar password.");
  }

  async function createPassword(e: React.FormEvent) {
    e.preventDefault();

    setErrorMessage("");
    setMessage("");

    if (password.length < 8) {
      setErrorMessage("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setSaving(true);

    const { error: passwordError } = await supabase.auth.updateUser({
      password,
    });

    if (passwordError) {
      setSaving(false);
      setErrorMessage(passwordError.message);
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      setSaving(false);
      setErrorMessage(
        "Password was created, but WorkRadar could not confirm the account setup. Please contact your manager."
      );
      return;
    }

    const response = await fetch("/api/complete-account-setup", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });

    const result = await response.json();

    setSaving(false);

    if (!response.ok) {
      setErrorMessage(
        result.error ||
          "Password was created, but WorkRadar could not mark the account as active."
      );
      return;
    }

    setMessage("Your WorkRadar account is ready!");

    setTimeout(() => {
      window.location.href = "/";
    }, 1200);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-5 py-10">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold">
            Work<span className="text-blue-600">Radar</span>
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            {verificationType === "invite"
              ? "Set up your new WorkRadar account"
              : "Continue your WorkRadar account setup"}
          </p>
        </div>

        {!verified ? (
          <form onSubmit={verifyCode} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-bold">
                Work Email
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-600"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-bold">
                Setup Code
              </label>

              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Code from your email"
                className="w-full rounded-lg border px-4 py-3 tracking-widest outline-none focus:border-blue-600"
                required
              />
            </div>

            {errorMessage && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {errorMessage}
              </div>
            )}

            {message && (
              <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={verifying}
              className="w-full rounded-lg bg-blue-600 py-3 font-bold text-white disabled:opacity-50"
            >
              {verifying ? "Checking Code..." : "Verify Code"}
            </button>

            <p className="text-center text-xs text-slate-400">
              Use the newest setup email. Older codes may no longer work.
            </p>
          </form>
        ) : (
          <form onSubmit={createPassword} className="space-y-4">
            <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
              Email verified. Create your password below.
            </div>

            <div>
              <label className="mb-1 block text-sm font-bold">
                Create Password
              </label>

              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-600"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-bold">
                Confirm Password
              </label>

              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Enter password again"
                className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-600"
                required
              />
            </div>

            {errorMessage && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {errorMessage}
              </div>
            )}

            {message && (
              <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-blue-600 py-3 font-bold text-white disabled:opacity-50"
            >
              {saving ? "Finishing Setup..." : "Create Password"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
