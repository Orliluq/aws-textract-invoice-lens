"use client";

import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserAttribute,
  CognitoUserPool,
  CognitoUserSession,
  ICognitoStorage,
} from "amazon-cognito-identity-js";

const PKCE_VERIFIER_KEY = "invoice_lens_pkce_verifier";
const ID_TOKEN_KEY = "invoice_lens_id_token";
const USER_EMAIL_KEY = "invoice_lens_user_email";

export interface CognitoConfig {
  userPoolId: string;
  domain: string;
  clientId: string;
  redirectUri: string;
}

class SessionCognitoStorage implements ICognitoStorage {
  setItem(key: string, value: string): string {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(key, value);
    }
    return value;
  }

  getItem(key: string): string | null {
    if (typeof window === "undefined") return null;
    return window.sessionStorage.getItem(key);
  }

  removeItem(key: string): void {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(key);
    }
  }

  clear(): void {
    if (typeof window !== "undefined") {
      window.sessionStorage.clear();
    }
  }
}

const sessionStorageAdapter = new SessionCognitoStorage();

export function getCognitoConfig(): CognitoConfig | null {
  const userPoolId = process.env.NEXT_PUBLIC_COGNITO_USER_POOL_ID?.trim() || "";
  const domain = process.env.NEXT_PUBLIC_COGNITO_DOMAIN?.trim() || "";
  const clientId = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID?.trim() || "";
  const redirectUri =
    process.env.NEXT_PUBLIC_COGNITO_REDIRECT_URI?.trim() ||
    (typeof window !== "undefined" ? `${window.location.origin}/` : "");

  if (!clientId || (!userPoolId && !domain)) {
    return null;
  }
  return {
    userPoolId,
    domain: domain.replace(/\/+$/, ""),
    clientId,
    redirectUri,
  };
}

function getUserPool(): CognitoUserPool {
  const cfg = getCognitoConfig();
  if (!cfg?.userPoolId || !cfg.clientId) {
    throw new Error("Falta configurar NEXT_PUBLIC_COGNITO_USER_POOL_ID y CLIENT_ID.");
  }
  return new CognitoUserPool({
    UserPoolId: cfg.userPoolId,
    ClientId: cfg.clientId,
    Storage: sessionStorageAdapter,
  });
}

export class CognitoAuthError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function translateCognitoError(err: unknown): CognitoAuthError {
  const raw = err as { code?: string; name?: string; message?: string };
  const code = raw?.code || raw?.name || "UnknownError";
  const fallback = raw?.message || "Ocurrió un error al autenticar con Amazon Cognito.";

  switch (code) {
    case "NotAuthorizedException":
      return new CognitoAuthError(code, "Correo o contraseña incorrectos.");
    case "UserNotFoundException":
      return new CognitoAuthError(code, "No existe una cuenta registrada con este correo.");
    case "UserNotConfirmedException":
      return new CognitoAuthError(
        code,
        "Tu cuenta aún no ha sido verificada. Ingresa el código enviado a tu correo."
      );
    case "UsernameExistsException":
      return new CognitoAuthError(
        code,
        "Ya existe una cuenta registrada con ese correo electrónico."
      );
    case "InvalidPasswordException":
      return new CognitoAuthError(
        code,
        "La contraseña no cumple los requisitos mínimos (12+ caracteres, mayúscula, minúscula, número y símbolo)."
      );
    case "CodeMismatchException":
      return new CognitoAuthError(code, "El código de verificación es incorrecto.");
    case "ExpiredCodeException":
      return new CognitoAuthError(
        code,
        "El código expiró. Solicita un reenvío para obtener uno nuevo."
      );
    case "LimitExceededException":
    case "TooManyRequestsException":
      return new CognitoAuthError(
        code,
        "Demasiados intentos en poco tiempo. Espera un momento antes de volver a intentarlo."
      );
    default:
      return new CognitoAuthError(code, fallback);
  }
}

export function signInWithCognito(
  email: string,
  password: string
): Promise<{ idToken: string; email: string }> {
  return new Promise((resolve, reject) => {
    const pool = getUserPool();
    const cleanEmail = email.trim().toLowerCase();
    const cognitoUser = new CognitoUser({
      Username: cleanEmail,
      Pool: pool,
      Storage: sessionStorageAdapter,
    });

    const authDetails = new AuthenticationDetails({
      Username: cleanEmail,
      Password: password,
    });

    cognitoUser.authenticateUser(authDetails, {
      onSuccess: (session: CognitoUserSession) => {
        const idToken = session.getIdToken().getJwtToken();
        setStoredToken(idToken);
        setStoredUserEmail(cleanEmail);
        resolve({ idToken, email: cleanEmail });
      },
      onFailure: (err) => {
        reject(translateCognitoError(err));
      },
      newPasswordRequired: () => {
        reject(
          new CognitoAuthError(
            "NewPasswordRequired",
            "Esta cuenta requiere cambio de contraseña inicial."
          )
        );
      },
    });
  });
}

export function signUpWithCognito(
  email: string,
  password: string
): Promise<{ userConfirmed: boolean }> {
  return new Promise((resolve, reject) => {
    const pool = getUserPool();
    const cleanEmail = email.trim().toLowerCase();
    const attributes = [
      new CognitoUserAttribute({
        Name: "email",
        Value: cleanEmail,
      }),
    ];

    pool.signUp(cleanEmail, password, attributes, [], (err, result) => {
      if (err || !result) {
        reject(translateCognitoError(err));
        return;
      }
      resolve({ userConfirmed: Boolean(result.userConfirmed) });
    });
  });
}

export function confirmSignUpWithCode(email: string, code: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const pool = getUserPool();
    const cognitoUser = new CognitoUser({
      Username: email.trim().toLowerCase(),
      Pool: pool,
      Storage: sessionStorageAdapter,
    });

    cognitoUser.confirmRegistration(code.trim(), true, (err) => {
      if (err) {
        reject(translateCognitoError(err));
        return;
      }
      resolve();
    });
  });
}

export function resendVerificationCode(email: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const pool = getUserPool();
    const cognitoUser = new CognitoUser({
      Username: email.trim().toLowerCase(),
      Pool: pool,
      Storage: sessionStorageAdapter,
    });

    cognitoUser.resendConfirmationCode((err) => {
      if (err) {
        reject(translateCognitoError(err));
        return;
      }
      resolve();
    });
  });
}

export function requestPasswordReset(email: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const pool = getUserPool();
    const cognitoUser = new CognitoUser({
      Username: email.trim().toLowerCase(),
      Pool: pool,
      Storage: sessionStorageAdapter,
    });

    cognitoUser.forgotPassword({
      onSuccess: () => resolve(),
      onFailure: (err) => reject(translateCognitoError(err)),
    });
  });
}

export function confirmPasswordReset(
  email: string,
  code: string,
  newPassword: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const pool = getUserPool();
    const cognitoUser = new CognitoUser({
      Username: email.trim().toLowerCase(),
      Pool: pool,
      Storage: sessionStorageAdapter,
    });

    cognitoUser.confirmPassword(code.trim(), newPassword, {
      onSuccess: () => resolve(),
      onFailure: (err) => reject(translateCognitoError(err)),
    });
  });
}

export function restoreCognitoSession(): Promise<{
  idToken: string;
  email: string | null;
} | null> {
  return new Promise((resolve) => {
    const cfg = getCognitoConfig();
    if (!cfg?.userPoolId) {
      const stored = getStoredToken();
      resolve(stored ? { idToken: stored, email: getStoredUserEmail() } : null);
      return;
    }

    const pool = getUserPool();
    const currentUser = pool.getCurrentUser();
    if (!currentUser) {
      const stored = getStoredToken();
      resolve(stored ? { idToken: stored, email: getStoredUserEmail() } : null);
      return;
    }

    currentUser.getSession((err: Error | null, session: CognitoUserSession | null) => {
      if (err || !session || !session.isValid()) {
        const stored = getStoredToken();
        resolve(stored ? { idToken: stored, email: getStoredUserEmail() } : null);
        return;
      }
      const idToken = session.getIdToken().getJwtToken();
      const payloadEmail =
        (session.getIdToken().payload?.email as string | undefined) ??
        currentUser.getUsername();
      setStoredToken(idToken);
      if (payloadEmail) setStoredUserEmail(payloadEmail);
      resolve({ idToken, email: payloadEmail || null });
    });
  });
}

export function signOutCognito(): void {
  const cfg = getCognitoConfig();
  if (cfg?.userPoolId) {
    try {
      const pool = getUserPool();
      pool.getCurrentUser()?.signOut();
    } catch {
      // Ignore cleanup errors
    }
  }
  setStoredToken(null);
  setStoredUserEmail(null);
}

function base64UrlEncode(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function generateCodeVerifier(): string {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  return base64UrlEncode(randomBytes);
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(digest);
}

export async function startCognitoLogin(config: CognitoConfig): Promise<void> {
  const verifier = generateCodeVerifier();
  const challenge = await generateCodeChallenge(verifier);
  sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);

  const params = new URLSearchParams({
    client_id: config.clientId,
    response_type: "code",
    scope: "openid email profile",
    redirect_uri: config.redirectUri,
    code_challenge_method: "S256",
    code_challenge: challenge,
  });

  window.location.assign(`${config.domain}/oauth2/authorize?${params.toString()}`);
}

export async function exchangeCognitoCodeIfPresent(
  config: CognitoConfig
): Promise<string | null> {
  if (typeof window === "undefined" || !config.domain) return null;

  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  if (!code) {
    return sessionStorage.getItem(ID_TOKEN_KEY);
  }

  const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
  if (!verifier) {
    return sessionStorage.getItem(ID_TOKEN_KEY);
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: config.clientId,
    code,
    redirect_uri: config.redirectUri,
    code_verifier: verifier,
  });

  const resp = await fetch(`${config.domain}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  sessionStorage.removeItem(PKCE_VERIFIER_KEY);
  url.searchParams.delete("code");
  url.searchParams.delete("state");
  window.history.replaceState({}, document.title, url.toString());

  if (!resp.ok) {
    throw new Error("No se pudo intercambiar el código OAuth con Cognito.");
  }

  const tokens = (await resp.json()) as { id_token?: string; access_token?: string };
  const jwt = tokens.id_token || tokens.access_token || null;
  if (jwt) {
    sessionStorage.setItem(ID_TOKEN_KEY, jwt);
  }
  return jwt;
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(ID_TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (!token) {
    sessionStorage.removeItem(ID_TOKEN_KEY);
  } else {
    sessionStorage.setItem(ID_TOKEN_KEY, token);
  }
}

export function getStoredUserEmail(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(USER_EMAIL_KEY);
}

export function setStoredUserEmail(email: string | null): void {
  if (typeof window === "undefined") return;
  if (!email) {
    sessionStorage.removeItem(USER_EMAIL_KEY);
  } else {
    sessionStorage.setItem(USER_EMAIL_KEY, email);
  }
}
