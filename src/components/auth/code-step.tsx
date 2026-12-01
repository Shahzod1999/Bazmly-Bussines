"use client";

import { tr } from "@/lib/i18n";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { authService, type VerificationPurpose } from "@/lib/api";
import { LinkButton, PrimaryButton, Screen, authError, formatPhone, inputCls, toE164 } from "./ui";

/**
 * Telegram orqali tasdiqlash: kod raqamning Telegramiga yuboriladi (backend Telegram Gateway),
 * to'g'ri kod bir martalik `verification_token` ga almashtiriladi.
 */
export function CodeStep({
  phone,
  purpose,
  onBack,
  onVerified,
}: {
  phone: string;
  purpose: VerificationPurpose;
  onBack: () => void;
  onVerified: (token: string) => void | Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const requested = useRef(false);

  const send = useCallback(async () => {
    setSending(true);
    setError(null);
    try {
      const res = await authService.sendCode(toE164(phone), purpose);
      setSent(true);
      setResendIn(res.resend_after_seconds);
    } catch (err) {
      setError(authError(err, tr("Kodni yuborib bo‘lmadi")));
    } finally {
      setSending(false);
    }
  }, [phone, purpose]);

  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    send();
  }, [send]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await authService.verifyCode(toE164(phone), purpose, code);
      await onVerified(res.verification_token);
    } catch (err) {
      setError(authError(err, tr("Kod noto‘g‘ri")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={tr("Tasdiqlash kodi")}
      subtitle={tr("+998 {0} raqamiga ulangan Telegram'ga kod yuborildi", formatPhone(phone))}
      onBack={onBack}
      error={error}
      footer={
        <>
          <PrimaryButton onClick={verify} disabled={code.length < 4 || !sent} loading={busy}>
            {tr("Tasdiqlash")}
          </PrimaryButton>
          {resendIn > 0 ? (
            <p className="text-center text-[15px] text-[#667085]">{tr("Qayta yuborish:")}{" "}{resendIn} s</p>
          ) : (
            <LinkButton onClick={send}>{sending ? tr("Yuborilmoqda…") : tr("Kodni qayta yuborish")}</LinkButton>
          )}
        </>
      }
    >
      <input
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
        onKeyDown={(e) => e.key === "Enter" && code.length >= 4 && verify()}
        placeholder={tr("Kod")}
        aria-label={tr("Tasdiqlash kodi")}
        className={`${inputCls} text-center text-2xl tracking-[0.4em]`}
      />
    </Screen>
  );
}
