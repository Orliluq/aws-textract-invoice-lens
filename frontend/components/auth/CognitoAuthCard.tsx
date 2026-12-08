"use client";

import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import { FormEvent, useState } from "react";
import {
  CognitoAuthError,
  CognitoConfig,
  confirmPasswordReset,
  confirmSignUpWithCode,
  requestPasswordReset,
  resendVerificationCode,
  setStoredToken,
  signInWithCognito,
  signUpWithCognito,
  startCognitoLogin,
} from "@/lib/cognito";

type AuthView = "signin" | "signup" | "verify" | "forgot" | "forgot_confirm";

interface CognitoAuthCardProps {
  cognitoConfig: CognitoConfig | null;
  onAuthenticated: (token: string, email: string | null) => void;
  onSwitchToDemo: () => void;
}

function evaluatePasswordPolicy(password: string) {
  return [
    { label: "Mínimo 12 caracteres", ok: password.length >= 12 },
    { label: "Una mayúscula (A-Z)", ok: /[A-Z]/.test(password) },
    { label: "Una minúscula (a-z)", ok: /[a-z]/.test(password) },
    { label: "Un número (0-9)", ok: /[0-9]/.test(password) },
    { label: "Un símbolo (!@#$...)", ok: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function CognitoAuthCard({
  cognitoConfig,
  onAuthenticated,
  onSwitchToDemo,
}: CognitoAuthCardProps) {
  const [view, setView] = useState<AuthView>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showManualJwt, setShowManualJwt] = useState(false);
  const [manualJwt, setManualJwt] = useState("");

  const passwordChecks = evaluatePasswordPolicy(password);
  const allPasswordRulesMet = passwordChecks.every((rule) => rule.ok);
  const srpReady = Boolean(cognitoConfig?.userPoolId && cognitoConfig?.clientId);

  const switchView = (next: AuthView) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setView(next);
  };

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);
    try {
      const result = await signInWithCognito(email, password);
      onAuthenticated(result.idToken, result.email);
    } catch (err) {
      if (err instanceof CognitoAuthError && err.code === "UserNotConfirmedException") {
        setInfoMsg(err.message);
        setView("verify");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!allPasswordRulesMet) {
      setErrorMsg("La contraseña aún no cumple todos los requisitos de seguridad.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Las contraseñas no coinciden.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { userConfirmed } = await signUpWithCognito(email, password);
      if (userConfirmed) {
        const result = await signInWithCognito(email, password);
        onAuthenticated(result.idToken, result.email);
      } else {
        setInfoMsg(
          `Enviamos un código de verificación a ${email.trim().toLowerCase()}. Ingresa el código para activar tu cuenta.`
        );
        setView("verify");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo crear la cuenta.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);
    try {
      await confirmSignUpWithCode(email, code);
      if (password) {
        const result = await signInWithCognito(email, password);
        onAuthenticated(result.idToken, result.email);
      } else {
        setCode("");
        setInfoMsg("Cuenta verificada correctamente. Ya puedes iniciar sesión.");
        setView("signin");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo verificar el código.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg("Ingresa tu correo para reenviar el código.");
      return;
    }
    setIsSubmitting(true);
    try {
      await resendVerificationCode(email);
      setInfoMsg("Enviamos un nuevo código de verificación a tu correo.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo reenviar el código.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);
    try {
      await requestPasswordReset(email);
      setPassword("");
      setConfirmPassword("");
      setInfoMsg("Enviamos un código de recuperación a tu correo electrónico.");
      setView("forgot_confirm");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo iniciar la recuperación.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!allPasswordRulesMet) {
      setErrorMsg("La nueva contraseña debe cumplir todos los requisitos.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Las contraseñas no coinciden.");
      return;
    }
    setIsSubmitting(true);
    try {
      await confirmPasswordReset(email, code, password);
      setCode("");
      setConfirmPassword("");
      setInfoMsg("Contraseña actualizada. Inicia sesión con tu nueva clave.");
      setView("signin");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo restablecer la contraseña.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Brand & Trust Sidebar */}
        <div className="flex flex-col justify-between bg-slate-900 p-6 text-white sm:p-8 lg:col-span-5">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 ring-1 ring-indigo-400/30">
                <ScanSearch className="h-5 w-5 text-indigo-300" />
              </div>
              <div>
                <p className="text-sm font-bold tracking-tight">Invoice Lens</p>
                <p className="text-xs text-slate-400">Modo AWS Live · Cognito</p>
              </div>
            </div>

            <div>
              <h2 className="text-lg font-bold tracking-tight text-white sm:text-xl">
                Procesamiento seguro con Amazon Textract
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
                Autentícate para analizar facturas reales con{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-indigo-200">
                  AnalyzeExpense
                </code>{" "}
                y revisar cada campo antes de exportar.
              </p>
            </div>

            <ul className="space-y-2.5 text-xs text-slate-300">
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>Carga directa cifrada (TLS + AES-256) a tu prefijo privado en S3.</span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>Expiración automática en 24h y eliminación manual desde el visor.</span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>Regla Human-in-the-Loop: nunca aprueba pagos automáticamente.</span>
              </li>
            </ul>
          </div>

          <div className="mt-6 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onSwitchToDemo}
              className="text-xs font-medium text-indigo-300 transition hover:text-indigo-200"
            >
              ← Volver a Demo Local (sin iniciar sesión)
            </button>
          </div>
        </div>

        {/* Auth Form Column */}
        <div className="p-5 sm:p-8 lg:col-span-7">
          {(view === "signin" || view === "signup") && (
            <div className="mb-6 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => switchView("signin")}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                  view === "signin"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => switchView("signup")}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                  view === "signup"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Crear cuenta
              </button>
            </div>
          )}

          {(view === "verify" || view === "forgot" || view === "forgot_confirm") && (
            <button
              type="button"
              onClick={() => switchView("signin")}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a iniciar sesión
            </button>
          )}

          <div className="mb-5">
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">
              {view === "signin" && "Ingresa a tu espacio de revisión"}
              {view === "signup" && "Crea tu cuenta en Invoice Lens"}
              {view === "verify" && "Verifica tu correo electrónico"}
              {view === "forgot" && "Recupera tu contraseña"}
              {view === "forgot_confirm" && "Define tu nueva contraseña"}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {view === "signin" &&
                "Usa el correo y contraseña registrados en Amazon Cognito."}
              {view === "signup" &&
                "Recibirás un código de verificación en tu bandeja de entrada."}
              {view === "verify" &&
                "Introduce el código de 6 dígitos enviado por Amazon Cognito."}
              {view === "forgot" &&
                "Te enviaremos un código temporal para restablecer tu acceso."}
              {view === "forgot_confirm" &&
                "Ingresa el código recibido y elige una contraseña segura."}
            </p>
          </div>

          {!srpReady && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Falta configurar{" "}
                <code className="font-mono font-semibold">
                  NEXT_PUBLIC_COGNITO_USER_POOL_ID
                </code>{" "}
                y{" "}
                <code className="font-mono font-semibold">
                  NEXT_PUBLIC_COGNITO_CLIENT_ID
                </code>{" "}
                en <code className="font-mono">.env.local</code>.
              </span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{infoMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {view === "signin" && (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="nombre@empresa.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="form-input-base pl-10"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-password"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Contraseña
                  </label>
                  <button
                    type="button"
                    onClick={() => switchView("forgot")}
                    className="text-xs font-medium text-indigo-600 transition hover:text-indigo-700"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="form-input-base pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !srpReady}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <KeyRound className="h-4 w-4" />
                {isSubmitting ? "Autenticando..." : "Iniciar sesión"}
              </button>
            </form>
          )}

          {view === "signup" && (
            <form onSubmit={handleSignUp} className="space-y-4">
              <div>
                <label
                  htmlFor="signup-email"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="signup-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="nombre@empresa.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="form-input-base pl-10"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="signup-password"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Contraseña
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="signup-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      placeholder="12+ caracteres"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="form-input-base pl-10 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-confirm"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Confirmar contraseña
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="signup-confirm"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      placeholder="Repite la contraseña"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="form-input-base pl-10"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Requisitos de contraseña
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {passwordChecks.map((rule) => (
                    <div
                      key={rule.label}
                      className={`flex items-center gap-1.5 text-xs ${
                        rule.ok ? "font-medium text-emerald-700" : "text-slate-500"
                      }`}
                    >
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          rule.ok ? "text-emerald-600" : "text-slate-300"
                        }`}
                      />
                      <span>{rule.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !srpReady}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? "Creando cuenta..." : "Crear cuenta y enviar código"}
              </button>
            </form>
          )}

          {view === "verify" && (
            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label
                  htmlFor="verify-email"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="verify-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="form-input-base pl-10"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="verify-code"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Código de verificación
                </label>
                <input
                  id="verify-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  placeholder="123456"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="form-input-base text-center font-mono text-base tracking-widest"
                />
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="submit"
                  disabled={isSubmitting || !srpReady}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  {isSubmitting ? "Verificando..." : "Confirmar código"}
                </button>
                <button
                  type="button"
                  onClick={handleResendCode}
                  disabled={isSubmitting}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
                >
                  Reenviar código
                </button>
              </div>
            </form>
          )}

          {view === "forgot" && (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <div>
                <label
                  htmlFor="forgot-email"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Correo electrónico de tu cuenta
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="nombre@empresa.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="form-input-base pl-10"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !srpReady}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {isSubmitting ? "Enviando..." : "Enviar código de recuperación"}
              </button>
            </form>
          )}

          {view === "forgot_confirm" && (
            <form onSubmit={handleConfirmReset} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-code"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Código de recuperación
                </label>
                <input
                  id="reset-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  placeholder="123456"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="form-input-base font-mono tracking-widest"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reset-pass"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Nueva contraseña
                  </label>
                  <input
                    id="reset-pass"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="form-input-base"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reset-pass-confirm"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Repetir contraseña
                  </label>
                  <input
                    id="reset-pass-confirm"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="form-input-base"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !srpReady}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {isSubmitting ? "Actualizando..." : "Guardar nueva contraseña"}
              </button>
            </form>
          )}

          {/* Optional advanced / fallback controls */}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => setShowManualJwt((prev) => !prev)}
                className="font-medium text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
              >
                {showManualJwt ? "Ocultar JWT manual" : "Acceso avanzado con JWT"}
              </button>

              {cognitoConfig?.domain && (
                <button
                  type="button"
                  onClick={() => startCognitoLogin(cognitoConfig)}
                  className="font-medium text-slate-500 hover:text-indigo-600"
                >
                  Portal clásico Hosted UI ↗
                </button>
              )}
            </div>

            {showManualJwt && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  placeholder="Pegar id_token JWT de Cognito"
                  value={manualJwt}
                  onChange={(e) => setManualJwt(e.target.value)}
                  className="form-input-base font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (manualJwt.trim()) {
                      setStoredToken(manualJwt.trim());
                      onAuthenticated(manualJwt.trim(), null);
                    }
                  }}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Usar token
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
