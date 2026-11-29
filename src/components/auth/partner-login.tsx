"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { authService, type PhoneCheckResult } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { CodeStep } from "./code-step";
import { Field, LinkButton, MIN_PASSWORD, PhoneInput, PrimaryButton, Screen, authError, formatPhone, inputCls, toE164 } from "./ui";

/*
 * Hamkor kirishi: telefon raqami + parol.
 * - Parol o'rnatilgan akkaunt: parol bilan kiradi; unutgan bo'lsa Telegram kodi bilan yangi parol o'rnatadi.
 * - Parolsiz akkaunt (masalan, mini ilovada Telegram orqali ochilgan): Telegram kodi bilan kiradi va parol o'rnatadi.
 * - Hodimlar: login va parol (raqamsiz).
 */

type Step = "phone" | "password" | "login_code" | "set_password" | "reset_code" | "reset_password" | "staff";

export function PasswordInput({
  value,
  onChange,
  autoFocus,
  autoComplete = "current-password",
  onEnter,
}: {
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
  autoComplete?: string;
  onEnter?: () => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
        placeholder="Parol"
        className={`${inputCls} pr-14`}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Parolni yashirish" : "Parolni ko‘rsatish"}
        className="absolute right-2 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-[#667085] cursor-pointer"
      >
        {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
      </button>
    </div>
  );
}

export function PartnerLogin({
  onBack,
  onDone,
  onSignup,
}: {
  onBack: () => void;
  /** Kirish muvaffaqiyatli — sahifa muassasani tekshirib yo'naltiradi */
  onDone: () => void;
  /** Raqam ro'yxatdan o'tmagan — akkaunt ochishga */
  onSignup: () => void;
}) {
  const { checkPhone, login, loginStaff, refreshUser } = useAuth();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [staffLogin, setStaffLogin] = useState("");
  const [check, setCheck] = useState<PhoneCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = (next: Step) => {
    setError(null);
    setStep(next);
  };

  const run = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(authError(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const submitPhone = () =>
    run(async () => {
      const res = await checkPhone(toE164(phone));
      setCheck(res);
      if (!res.registered) {
        setError("Bu raqam bilan akkaunt yo‘q. Restoran yoki to‘yxona uchun akkaunt oching.");
        return;
      }
      setPassword("");
      if (res.password_required) return go("password");
      if (res.verification_required) return go("login_code");
      // Parolsiz akkaunt, backend kod talab qilmaydi: raqam bilan kiriladi va parol o'rnatiladi
      await login({ phone: toE164(phone) });
      setPassword2("");
      go("set_password");
    }, "Raqamni tekshirib bo‘lmadi");

  const newPasswordValid = password.length >= MIN_PASSWORD && password === password2;
  const newPasswordFields = (onEnter: () => void) => (
    <>
      <Field label="Yangi parol" hint={`Kamida ${MIN_PASSWORD} ta belgi`}>
        <PasswordInput value={password} onChange={setPassword} autoFocus autoComplete="new-password" />
      </Field>
      <Field label="Parolni takrorlang">
        <PasswordInput value={password2} onChange={setPassword2} autoComplete="new-password" onEnter={onEnter} />
      </Field>
      {password2 && password !== password2 && <p className="text-sm text-red-500 font-medium">Parollar bir xil emas</p>}
    </>
  );

  if (step === "phone") {
    return (
      <Screen
        title="Kirish"
        subtitle="Hamkor akkauntingiz telefon raqamini kiriting"
        onBack={onBack}
        error={error}
        footer={
          <>
            <PrimaryButton onClick={submitPhone} disabled={phone.length !== 9} loading={busy}>
              Davom etish
            </PrimaryButton>
            {check && !check.registered && <LinkButton onClick={onSignup}>Akkaunt ochish</LinkButton>}
            <LinkButton onClick={() => go("staff")}>Hodim sifatida kirish</LinkButton>
          </>
        }
      >
        <Field label="Telefon raqami">
          <PhoneInput value={phone} onChange={setPhone} autoFocus />
        </Field>
      </Screen>
    );
  }

  if (step === "password") {
    const submit = () =>
      run(async () => {
        await login({ phone: toE164(phone), password });
        onDone();
      }, "Parol noto‘g‘ri");
    return (
      <Screen
        title="Parolni kiriting"
        subtitle={`+998 ${formatPhone(phone)}`}
        onBack={() => go("phone")}
        error={error}
        footer={
          <>
            <PrimaryButton onClick={submit} disabled={!password} loading={busy}>
              Kirish
            </PrimaryButton>
            <LinkButton onClick={() => go("reset_code")}>Parolni unutdingizmi?</LinkButton>
          </>
        }
      >
        <PasswordInput value={password} onChange={setPassword} autoFocus onEnter={() => password && submit()} />
      </Screen>
    );
  }

  if (step === "login_code") {
    return (
      <CodeStep
        phone={phone}
        purpose="login"
        onBack={() => go("phone")}
        onVerified={async (token) => {
          await login({ phone: toE164(phone), verification_token: token });
          // Hamkor panelga parol bilan kiriladi — parolsiz akkauntga parol o'rnatiladi
          go("set_password");
        }}
      />
    );
  }

  if (step === "set_password") {
    const submit = () =>
      run(async () => {
        await authService.setPassword({ new_password: password });
        onDone();
      }, "Parolni saqlab bo‘lmadi");
    return (
      <Screen
        title="Parol o‘rnating"
        subtitle="Keyingi safar hamkor paneliga telefon raqami va shu parol bilan kirasiz"
        error={error}
        footer={
          <PrimaryButton onClick={submit} disabled={!newPasswordValid} loading={busy}>
            Saqlash
          </PrimaryButton>
        }
      >
        {newPasswordFields(() => newPasswordValid && submit())}
      </Screen>
    );
  }

  if (step === "reset_code") {
    return (
      <CodeStep
        phone={phone}
        purpose="reset_password"
        onBack={() => go("password")}
        onVerified={(token) => {
          setResetToken(token);
          setPassword("");
          setPassword2("");
          go("reset_password");
        }}
      />
    );
  }

  if (step === "reset_password") {
    const submit = () =>
      run(async () => {
        await authService.resetPassword({ phone: toE164(phone), verification_token: resetToken, new_password: password });
        await refreshUser();
        onDone();
      }, "Parolni yangilab bo‘lmadi");
    return (
      <Screen
        title="Yangi parol"
        subtitle="Parol yangilangach, boshqa qurilmalardagi seanslar yopiladi"
        onBack={() => go("password")}
        error={error}
        footer={
          <PrimaryButton onClick={submit} disabled={!newPasswordValid} loading={busy}>
            Saqlash va kirish
          </PrimaryButton>
        }
      >
        {newPasswordFields(() => newPasswordValid && submit())}
      </Screen>
    );
  }

  // Hodim: login va parol
  const submitStaff = () =>
    run(async () => {
      await loginStaff({ login: staffLogin.trim(), password });
      onDone();
    }, "Login yoki parol noto‘g‘ri");
  return (
    <Screen
      title="Hodim sifatida kirish"
      subtitle="Login va parolni muassasa egasi beradi"
      onBack={() => go("phone")}
      error={error}
      footer={
        <PrimaryButton onClick={submitStaff} disabled={!staffLogin.trim() || !password} loading={busy}>
          Kirish
        </PrimaryButton>
      }
    >
      <Field label="Login">
        <input value={staffLogin} onChange={(e) => setStaffLogin(e.target.value)} autoComplete="username" autoFocus className={inputCls} />
      </Field>
      <Field label="Parol">
        <PasswordInput value={password} onChange={setPassword} onEnter={() => staffLogin.trim() && password && submitStaff()} />
      </Field>
    </Screen>
  );
}
